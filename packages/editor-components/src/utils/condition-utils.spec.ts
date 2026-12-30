import { expect, test } from 'vitest';

import {
    appendCondition,
    BaseCondition,
    cloneCondition,
    ConditionNode,
    deleteConditionAtPath,
    generateId,
    getConditionAtPath,
    getLogicalGroupAtPath,
    insertConditionAfterPath,
    LogicalCondition,
    moveCondition,
    updateConditionAtPath,
} from './condition-utils.js';

test('getLogicalGroupAtPath returns root for empty path when root is logical', () => {
    const root: LogicalCondition = {
        id: generateId(),
        condition: 'and',
        conditions: [],
    };
    const res = getLogicalGroupAtPath(root, []);
    expect(res).not.toBeNull();
    expect(res?.condition).toBe('and');
});

test('getLogicalGroupAtPath returns nested logical group', () => {
    const nested: LogicalCondition = {
        id: generateId(),
        condition: 'not',
        conditions: [{ id: generateId(), condition: 'and', conditions: [] }],
    };
    const root: LogicalCondition = {
        id: generateId(),
        condition: 'and',
        conditions: [nested],
    };
    const res = getLogicalGroupAtPath(root, [0]);
    expect(res).not.toBeNull();
    expect(res?.condition).toBe('not');
});

test('getLogicalGroupAtPath returns null for base condition path', () => {
    const base = {
        id: generateId(),
        condition: 'foo',
        property: '',
        logic: 'is',
        values: [],
    };
    const root: LogicalCondition = {
        id: generateId(),
        condition: 'and',
        conditions: [base],
    } as any;
    const res = getLogicalGroupAtPath(root, [0]);
    expect(res).toBeNull();
});

const leaf = (id: string): BaseCondition => ({ id, condition: 'entity' });
const group = (
    id: string,
    conditions: ConditionNode[],
    condition: 'and' | 'or' | 'not' = 'and',
): LogicalCondition => ({ id, condition, conditions });
const ids = (node: ConditionNode): string[] =>
    ((node as LogicalCondition).conditions ?? []).map((c) => c.id as string);

// root: [a, g1: [b, g2: [c]], d]
const tree = (): LogicalCondition =>
    group('root', [
        leaf('a'),
        group('g1', [leaf('b'), group('g2', [leaf('c')], 'or')]),
        leaf('d'),
    ]);

test('getConditionAtPath finds nested nodes and returns null for bad paths', () => {
    const root = tree();
    expect(getConditionAtPath(root, [])).toBe(root);
    expect(getConditionAtPath(root, [0])?.id).toBe('a');
    expect(getConditionAtPath(root, [2])?.id).toBe('d');
    expect(getConditionAtPath(root, [1, 1, 0])?.id).toBe('c');
    expect(getConditionAtPath(root, [5])).toBeNull();
    expect(getConditionAtPath(root, [-1])).toBeNull();
    expect(getConditionAtPath(root, [0, 0])).toBeNull();
    expect(getConditionAtPath(root, [1, 9, 0])).toBeNull();
    expect(getConditionAtPath(leaf('x'), [0])).toBeNull();
});

test('deleteConditionAtPath removes first, last and nested children without mutating', () => {
    const root = tree();
    expect(ids(deleteConditionAtPath(root, [0]))).toEqual(['g1', 'd']);
    expect(ids(deleteConditionAtPath(root, [2]))).toEqual(['a', 'g1']);
    const nested = deleteConditionAtPath(root, [1, 1, 0]);
    expect(ids(getConditionAtPath(nested, [1, 1]) as LogicalCondition)).toEqual(
        [],
    );
    expect(ids(root)).toEqual(['a', 'g1', 'd']);
    expect(ids(getConditionAtPath(root, [1, 1]) as LogicalCondition)).toEqual([
        'c',
    ]);
});

test('deleteConditionAtPath on the root returns an empty group', () => {
    const res = deleteConditionAtPath(tree(), []) as LogicalCondition;
    expect(res.condition).toBe('and');
    expect(res.conditions).toEqual([]);
    expect(res.id).toBeTruthy();
});

test('deleteConditionAtPath returns root for a missing child or a leaf root', () => {
    const root = tree();
    expect(deleteConditionAtPath(root, [7, 0])).toBe(root);
    const l = leaf('x');
    expect(deleteConditionAtPath(l, [0])).toBe(l);
});

test('appendCondition adds after the last child, group or not', () => {
    const root = tree();
    expect(ids(appendCondition(root, [], leaf('n')))).toEqual([
        'a',
        'g1',
        'd',
        'n',
    ]);
    const nested = appendCondition(root, [1], leaf('n'));
    expect(ids(getConditionAtPath(nested, [1])!)).toEqual(['b', 'g2', 'n']);
});

test('appendCondition assigns an id and ignores a target that is no group', () => {
    const root = tree();
    const res = appendCondition(root, [], { condition: 'entity' });
    expect(getConditionAtPath(res, [3])?.id).toBeTruthy();
    expect(appendCondition(root, [0], leaf('n'))).toBe(root);
    expect(appendCondition(root, [8], leaf('n'))).toBe(root);
});

test('insertConditionAfterPath inserts at root and nested levels', () => {
    const root = tree();
    expect(ids(insertConditionAfterPath(root, [0], leaf('n')))).toEqual([
        'a',
        'n',
        'g1',
        'd',
    ]);
    expect(ids(insertConditionAfterPath(root, [2], leaf('n')))).toEqual([
        'a',
        'g1',
        'd',
        'n',
    ]);
    const nested = insertConditionAfterPath(root, [1, 0], leaf('n'));
    expect(ids(getConditionAtPath(nested, [1]) as LogicalCondition)).toEqual([
        'b',
        'n',
        'g2',
    ]);
    expect(insertConditionAfterPath(root, [], leaf('n'))).toBe(root);
    const l = leaf('x');
    expect(insertConditionAfterPath(l, [0], leaf('n'))).toBe(l);
});

test('updateConditionAtPath updates root, direct and nested nodes immutably', () => {
    const root = tree();
    const rename =
        (id: string) =>
        (c: ConditionNode): ConditionNode => ({ ...c, id });

    expect(updateConditionAtPath(root, [], rename('r2')).id).toBe('r2');
    const direct = updateConditionAtPath(root, [0], rename('a2'));
    expect(ids(direct)).toEqual(['a2', 'g1', 'd']);
    const deep = updateConditionAtPath(root, [1, 1, 0], rename('c2'));
    expect(getConditionAtPath(deep, [1, 1, 0])?.id).toBe('c2');
    expect(getConditionAtPath(root, [1, 1, 0])?.id).toBe('c');
    // untouched siblings keep their identity
    expect((deep as LogicalCondition).conditions[0]).toBe(root.conditions[0]);
    expect((deep as LogicalCondition).conditions[2]).toBe(root.conditions[2]);
});

test('updateConditionAtPath returns root for missing paths or leaf roots', () => {
    const root = tree();
    const fn = (c: ConditionNode) => ({ ...c, id: 'zzz' });
    expect(updateConditionAtPath(root, [9], fn)).toBe(root);
    expect(updateConditionAtPath(root, [0, 0], fn)).toEqual(root);
    const l = leaf('x');
    expect(updateConditionAtPath(l, [0], fn)).toBe(l);
});

test('cloneCondition gives fresh ids all the way down and shares no groups', () => {
    const root = tree();
    const clone = cloneCondition(root) as LogicalCondition;
    const collect = (n: ConditionNode): string[] => [
        n.id as string,
        ...((n as LogicalCondition).conditions ?? []).flatMap(collect),
    ];
    const original = collect(root);
    const cloned = collect(clone);
    expect(cloned).toHaveLength(original.length);
    expect(cloned.filter((i) => original.includes(i))).toEqual([]);
    expect(new Set(cloned).size).toBe(cloned.length);
    expect(clone.conditions).not.toBe(root.conditions);
    expect((clone.conditions[1] as LogicalCondition).conditions).not.toBe(
        (root.conditions[1] as LogicalCondition).conditions,
    );
    expect(clone.condition).toBe('and');
    expect(
        (getConditionAtPath(clone, [1, 1]) as LogicalCondition).condition,
    ).toBe('or');
});

test('cloneCondition copies a leaf with a new id and keeps its fields', () => {
    const l: BaseCondition = {
        id: 'x',
        condition: 'entity',
        entity: 'light.a',
        values: [{ value: '1', valueType: 'num' }],
    };
    const clone = cloneCondition(l) as BaseCondition;
    expect(clone).not.toBe(l);
    expect(clone.id).not.toBe('x');
    expect(clone.entity).toBe('light.a');
    expect(clone.values).toEqual(l.values);
});

// root: [a, g1: [b, g2: [c]], d], written as its ids
const shape = (node: ConditionNode): unknown =>
    'conditions' in node ? { [node.id!]: node.conditions.map(shape) } : node.id;

test('moveCondition reorders within a group, to the index after removal', () => {
    const root = tree();
    expect(shape(moveCondition(root, [0], [], 2))).toEqual({
        root: [{ g1: ['b', { g2: ['c'] }] }, 'd', 'a'],
    });
    expect(shape(moveCondition(root, [2], [], 0))).toEqual({
        root: ['d', 'a', { g1: ['b', { g2: ['c'] }] }],
    });
    expect(shape(root)).toEqual(shape(tree()));
});

test('moveCondition reads both paths as they are before the move', () => {
    // g1 moves up to [0] once a is gone
    expect(shape(moveCondition(tree(), [0], [1, 1], 1))).toEqual({
        root: [{ g1: ['b', { g2: ['c', 'a'] }] }, 'd'],
    });
    expect(shape(moveCondition(tree(), [1, 1, 0], [], 1))).toEqual({
        root: ['a', 'c', { g1: ['b', { g2: [] }] }, 'd'],
    });
});

test('moveCondition leaves a target path the removal does not shift', () => {
    // a target before the condition that moves
    expect(shape(moveCondition(tree(), [2], [1], 0))).toEqual({
        root: ['a', { g1: ['d', 'b', { g2: ['c'] }] }],
    });
    // a target on another branch
    const root = group('root', [
        group('g', [leaf('a')]),
        group('h', [leaf('b'), leaf('c')]),
    ]);
    expect(shape(moveCondition(root, [1, 1], [0], 1))).toEqual({
        root: [{ g: ['a', 'c'] }, { h: ['b'] }],
    });
    // a deeper target under another group
    const nested = group('root', [
        group('g', [group('sub', [])]),
        group('h', [leaf('b'), leaf('c')]),
    ]);
    expect(shape(moveCondition(nested, [1, 0], [0, 0], 0))).toEqual({
        root: [{ g: [{ sub: ['b'] }] }, { h: ['c'] }],
    });
});

test('moveCondition moves a group with its children into an empty group', () => {
    const root = group('root', [
        group('g', [leaf('a')]),
        group('empty', [], 'not'),
    ]);
    expect(shape(moveCondition(root, [0], [1], 0))).toEqual({
        root: [{ empty: [{ g: ['a'] }] }],
    });
});

test('moveCondition returns the same tree for a move that cannot be made', () => {
    const root = tree();
    // no such condition, and the root itself
    expect(moveCondition(root, [9], [], 0)).toBe(root);
    expect(moveCondition(root, [], [1], 0)).toBe(root);
    // the target is missing or is not a group
    expect(moveCondition(root, [0], [9], 0)).toBe(root);
    expect(moveCondition(root, [0], [2], 0)).toBe(root);
    // a group into itself and into its own child
    expect(moveCondition(root, [1], [1], 0)).toBe(root);
    expect(moveCondition(root, [1], [1, 1], 0)).toBe(root);
});
