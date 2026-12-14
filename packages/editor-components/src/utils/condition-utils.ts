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
 * Inserts a condition at the given index inside the parent defined by parentPath.
 * index is clamped between 0 and the number of children.
 * Returns a new root; does nothing if the target isn't a logical condition.
 */
export function insertConditionAtIndex(
    root: ConditionNode,
    parentPath: ConditionPath,
    index: number,
    condition: ConditionNode,
): ConditionNode {
    const parent =
        parentPath.length === 0 ? root : getConditionAtPath(root, parentPath);
    if (!parent || !isLogicalCondition(parent)) return root;

    const withId = ensureIds(condition);
    const clampedIndex = Math.max(0, Math.min(index, parent.conditions.length));
    if (parentPath.length === 0) {
        return {
            ...root,
            conditions: [
                ...parent.conditions.slice(0, clampedIndex),
                withId,
                ...parent.conditions.slice(clampedIndex),
            ],
        } as LogicalCondition;
    }

    return updateConditionAtPath(root, parentPath, (node) => {
        if (!isLogicalCondition(node)) return node;
        return {
            ...node,
            conditions: [
                ...node.conditions.slice(0, clampedIndex),
                withId,
                ...node.conditions.slice(clampedIndex),
            ],
        };
    });
}

/**
 * Returns the path to the condition with the given id, or null if not found.
 */
export function findConditionPathById(
    root: ConditionNode,
    id: string,
): ConditionPath | null {
    if (root.id === id) return [];
    if (!isLogicalCondition(root)) return null;
    for (let i = 0; i < root.conditions.length; i++) {
        const child = root.conditions[i];
        const res = findConditionPathById(child, id);
        if (res !== null) return [i, ...res];
    }
    return null;
}

/**
 * Small helper that checks whether a new condition can be inserted into the group at parentPath.
 * Returns true if the parent group exists and is a logical group.
 * Returns true if insertion is allowed.
 */
// Utility: check if the given path points to a logical group (AND/OR/NOT)
// NOTE: isLogicalGroupAtPath was removed. Use `getLogicalGroupAtPath(root, path) !== null` instead.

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

/**
 * Inserts a condition at the end of the specified path, grouping base conditions before logical groups
 * @param root The root condition node
 * @param path Array of indices representing the parent path
 * @param condition The condition to insert
 * @returns New root with condition inserted
 */
export function insertConditionAtPath(
    root: ConditionNode,
    path: ConditionPath,
    condition: ConditionNode,
): ConditionNode {
    const parent = path.length === 0 ? root : getConditionAtPath(root, path);

    if (!parent || !isLogicalCondition(parent)) return root;

    const withId = ensureIds(condition);

    // Insert base conditions before logical groups to keep structure intuitive
    let insertIndex = parent.conditions.length;
    if (!isLogicalCondition(withId)) {
        const firstGroupIndex = parent.conditions.findIndex((c) =>
            isLogicalCondition(c),
        );
        if (firstGroupIndex !== -1) {
            insertIndex = firstGroupIndex;
        }
    }

    if (path.length === 0) {
        return {
            ...root,
            conditions: [
                ...parent.conditions.slice(0, insertIndex),
                withId,
                ...parent.conditions.slice(insertIndex),
            ],
        } as LogicalCondition;
    }

    return updateConditionAtPath(root, path, (node) => {
        if (!isLogicalCondition(node)) return node;
        return {
            ...node,
            conditions: [
                ...node.conditions.slice(0, insertIndex),
                withId,
                ...node.conditions.slice(insertIndex),
            ],
        };
    });
}

/**
 * Inserts a condition before the target path
 * @param root The root condition node
 * @param targetPath Array of indices representing where to insert before
 * @param condition The condition to insert
 * @returns New root with condition inserted
 */
export function insertConditionBeforePath(
    root: ConditionNode,
    targetPath: ConditionPath,
    condition: ConditionNode,
): ConditionNode {
    if (targetPath.length === 0) return root;

    const parentPath = targetPath.slice(0, -1);
    const index = targetPath[targetPath.length - 1];
    const withId = ensureIds(condition);

    if (parentPath.length === 0) {
        if (!isLogicalCondition(root)) return root;
        return {
            ...root,
            conditions: [
                ...root.conditions.slice(0, index),
                withId,
                ...root.conditions.slice(index),
            ],
        };
    }

    return updateConditionAtPath(root, parentPath, (node) => {
        if (!isLogicalCondition(node)) return node;
        return {
            ...node,
            conditions: [
                ...node.conditions.slice(0, index),
                withId,
                ...node.conditions.slice(index),
            ],
        };
    });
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

    const parentPath = targetPath.slice(0, -1);
    const index = targetPath[targetPath.length - 1];
    const withId = ensureIds(condition);

    if (parentPath.length === 0) {
        if (!isLogicalCondition(root)) return root;
        return {
            ...root,
            conditions: [
                ...root.conditions.slice(0, index + 1),
                withId,
                ...root.conditions.slice(index + 1),
            ],
        };
    }

    return updateConditionAtPath(root, parentPath, (node) => {
        if (!isLogicalCondition(node)) return node;
        return {
            ...node,
            conditions: [
                ...node.conditions.slice(0, index + 1),
                withId,
                ...node.conditions.slice(index + 1),
            ],
        };
    });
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
