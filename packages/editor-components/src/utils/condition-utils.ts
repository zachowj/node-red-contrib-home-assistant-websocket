/**
 * Utility functions for condition tree manipulation
 */

export type ConditionPath = number[];

export interface ConditionValue {
    value: string;
    valueType: string;
}

/**
 * A leaf of the tree. Which keys it has depends on its `condition`; editor ids
 * are never emitted.
 */
export interface BaseCondition {
    id?: string;
    condition: string;
    /** absent = true */
    enabled?: boolean;
    /** Which of the triggering entity's states a `trigger_entity` leaf reads. */
    state?: string;
    /** The entity of an `entity` leaf (e.g. 'light.living_room'). */
    entity?: string;
    property?: string;
    /** For a `context` leaf: 'flow' or 'global'. */
    propertyType?: string;
    operator?: string;
    values?: ConditionValue[];
    /** Applies to the actual value only; absent = raw. */
    cast?: string;
    /** The expression of a `jsonata` leaf. */
    expression?: string;
}

export interface LogicalCondition {
    id?: string;
    condition: 'and' | 'or' | 'not';
    conditions: ConditionNode[];
    /** absent = true */
    enabled?: boolean;
}

export type ConditionNode = BaseCondition | LogicalCondition;

const ID_SEPARATOR = '_';

/**
 * Generates a unique ID for conditions
 */
export function generateId(): string {
    return `${Date.now()}${ID_SEPARATOR}${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Type guard to check if a condition is a logical group (AND/OR/NOT)
 */
export function isLogicalCondition(
    condition: ConditionNode,
): condition is LogicalCondition {
    return ['and', 'or', 'not'].includes(condition.condition);
}

/**
 * Recursively ensures all conditions have IDs
 */
export function ensureIds(condition: ConditionNode): ConditionNode {
    if (!condition) return { condition: 'and', conditions: [] };
    const withId = { ...condition, id: condition.id || generateId() };
    if (isLogicalCondition(withId)) {
        return {
            ...withId,
            conditions: withId.conditions.map((c) => ensureIds(c)),
        };
    }
    return withId;
}

/**
 * Recursively removes IDs from conditions (for export)
 */
export function removeIds(condition: ConditionNode): ConditionNode {
    if (isLogicalCondition(condition)) {
        const { id: _id, ...rest } = condition;
        return {
            ...rest,
            conditions: condition.conditions.map((c) => removeIds(c)),
        } as LogicalCondition;
    }
    const { id: _id, ...rest } = condition;
    return rest as BaseCondition;
}

/**
 * Gets a condition at the specified path in the tree
 * @param root The root condition node
 * @param path Array of indices representing the path
 * @returns The condition at the path, or null if not found
 */
export function getConditionAtPath(
    root: ConditionNode,
    path: ConditionPath,
): ConditionNode | null {
    if (path.length === 0) return root;

    if (!isLogicalCondition(root)) return null;

    const [index, ...restPath] = path;
    const child = root.conditions[index];

    if (!child) return null;
    if (restPath.length === 0) return child;

    return getConditionAtPath(child, restPath);
}

/**
 * Deletes a condition at the specified path
 * @param root The root condition node
 * @param path Array of indices representing the path
 * @returns New root with condition removed
 */
export function deleteConditionAtPath(
    root: ConditionNode,
    path: ConditionPath,
): ConditionNode {
    if (path.length === 0) {
        // Can't delete root, return empty group
        return { id: generateId(), condition: 'and', conditions: [] };
    }

    if (!isLogicalCondition(root)) return root;

    const [index, ...restPath] = path;

    if (restPath.length === 0) {
        // Direct child, remove it
        return {
            ...root,
            conditions: root.conditions.filter((_, i) => i !== index),
        };
    }

    // Recurse deeper
    const child = root.conditions[index];
    if (!child) return root;

    return {
        ...root,
        conditions: root.conditions.map((c, i) =>
            i === index ? deleteConditionAtPath(c, restPath) : c,
        ),
    };
}

/**
 * Returns the logical group at the given path, or null if not a logical group
 */
export function getLogicalGroupAtPath(
    root: ConditionNode,
    parentPath: ConditionPath,
): LogicalCondition | null {
    const parent =
        parentPath.length === 0 ? root : getConditionAtPath(root, parentPath);
    if (!parent || !isLogicalCondition(parent)) return null;
    return parent;
}

/** Inserts into the group at groupPath; index is clamped to its children. */
function insertIntoGroup(
    root: ConditionNode,
    groupPath: ConditionPath,
    index: number,
    condition: ConditionNode,
): ConditionNode {
    return updateConditionAtPath(root, groupPath, (node) => {
        if (!isLogicalCondition(node)) return node;
        const conditions = [...node.conditions];
        conditions.splice(Math.max(0, index), 0, condition);
        return { ...node, conditions };
    });
}

/**
 * Adds a condition as the last child of the group at groupPath. Returns root
 * unchanged if there is no group there.
 */
export function appendCondition(
    root: ConditionNode,
    groupPath: ConditionPath,
    condition: ConditionNode,
): ConditionNode {
    const group = getLogicalGroupAtPath(root, groupPath);
    if (!group) return root;
    return insertIntoGroup(
        root,
        groupPath,
        group.conditions.length,
        ensureIds(condition),
    );
}

/** Where `path` points once the condition at `removed` is gone. */
function pathAfterRemoval(
    path: ConditionPath,
    removed: ConditionPath,
): ConditionPath {
    const depth = removed.length - 1;
    const isLaterSibling =
        path.length > depth &&
        removed.slice(0, depth).every((index, i) => path[i] === index) &&
        path[depth] > removed[depth];
    return isLaterSibling
        ? path.map((index, i) => (i === depth ? index - 1 : index))
        : path;
}

/**
 * Moves the condition at `from` into the group at `toGroup`. Both paths are
 * read before the move; `index` is its place among that group's children after
 * it. Ids are kept. Returns root unchanged if the move can't be made: nothing
 * to move, no group to take it, or a group moved into itself.
 */
export function moveCondition(
    root: ConditionNode,
    from: ConditionPath,
    toGroup: ConditionPath,
    index: number,
): ConditionNode {
    const moved = from.length ? getConditionAtPath(root, from) : null;
    const intoItself = from.every((step, i) => toGroup[i] === step);
    if (!moved || intoItself || !getLogicalGroupAtPath(root, toGroup)) {
        return root;
    }
    return insertIntoGroup(
        deleteConditionAtPath(root, from),
        pathAfterRemoval(toGroup, from),
        index,
        moved,
    );
}

/**
 * Inserts a condition after the target path
 * @param root The root condition node
 * @param targetPath Array of indices representing where to insert after
 * @param condition The condition to insert
 * @returns New root with condition inserted
 */
export function insertConditionAfterPath(
    root: ConditionNode,
    targetPath: ConditionPath,
    condition: ConditionNode,
): ConditionNode {
    if (targetPath.length === 0) return root;

    return insertIntoGroup(
        root,
        targetPath.slice(0, -1),
        targetPath[targetPath.length - 1] + 1,
        ensureIds(condition),
    );
}

/**
 * Updates a condition at the specified path using an updater function
 * @param root The root condition node
 * @param path Array of indices representing the path
 * @param updater Function to transform the condition
 * @returns New root with condition updated
 */
export function updateConditionAtPath(
    root: ConditionNode,
    path: ConditionPath,
    updater: (condition: ConditionNode) => ConditionNode,
): ConditionNode {
    if (path.length === 0) return updater(root);

    if (!isLogicalCondition(root)) return root;

    const [index, ...restPath] = path;
    const child = root.conditions[index];

    if (!child) return root;

    if (restPath.length === 0) {
        return {
            ...root,
            conditions: root.conditions.map((c, i) =>
                i === index ? updater(c) : c,
            ),
        };
    }

    return {
        ...root,
        conditions: root.conditions.map((c, i) =>
            i === index ? updateConditionAtPath(c, restPath, updater) : c,
        ),
    };
}

/**
 * Deep clones a condition tree
 */
export function cloneCondition(condition: ConditionNode): ConditionNode {
    if (isLogicalCondition(condition)) {
        return {
            ...condition,
            id: generateId(),
            conditions: condition.conditions.map((c) => cloneCondition(c)),
        };
    }
    return { ...condition, id: generateId() };
}
