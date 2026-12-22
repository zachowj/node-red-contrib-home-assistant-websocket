import { expect, test } from 'vitest';

import {
    BaseCondition,
    cloneCondition,
    ConditionNode,
    deleteConditionAtPath,
    findConditionPathById,
    generateId,
    getConditionAtPath,
    getLogicalGroupAtPath,
    insertConditionAfterPath,
    insertConditionAtIndex,
    insertConditionAtPath,
    insertConditionBeforePath,
    LogicalCondition,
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

test('insertConditionAtIndex inserts at the start, middle and end and clamps', () => {
    const root = tree();
    expect(ids(insertConditionAtIndex(root, [], 0, leaf('n')))).toEqual([
        'n',
        'a',
        'g1',
        'd',
    ]);
    expect(ids(insertConditionAtIndex(root, [], 1, leaf('n')))).toEqual([
        'a',
        'n',
        'g1',
        'd',
    ]);
    expect(ids(insertConditionAtIndex(root, [], 99, leaf('n')))).toEqual([
        'a',
        'g1',
        'd',
        'n',
    ]);
    expect(ids(insertConditionAtIndex(root, [], -5, leaf('n')))).toEqual([
        'n',
        'a',
        'g1',
        'd',
    ]);
});

test('insertConditionAtIndex inserts into a nested parent', () => {
    const res = insertConditionAtIndex(tree(), [1], 1, leaf('n'));
    expect(ids(getConditionAtPath(res, [1]) as LogicalCondition)).toEqual([
        'b',
        'n',
        'g2',
    ]);
});

test('insertConditionAtIndex assigns an id when missing and ignores invalid parents', () => {
    const res = insertConditionAtIndex(tree(), [], 0, {
        condition: 'entity',
    });
    expect((res as LogicalCondition).conditions[0].id).toBeTruthy();

    const root = tree();
    expect(insertConditionAtIndex(root, [0], 0, leaf('n'))).toBe(root);
    expect(insertConditionAtIndex(root, [9], 0, leaf('n'))).toBe(root);
});

test('insertConditionAtIndex leaves a leaf at a nested parent path untouched', () => {
    const root = tree();
    expect(insertConditionAtIndex(root, [1, 0], 0, leaf('n'))).toBe(root);
});

test('findConditionPathById finds root, nested and missing ids', () => {
    const root = tree();
    expect(findConditionPathById(root, 'root')).toEqual([]);
    expect(findConditionPathById(root, 'a')).toEqual([0]);
    expect(findConditionPathById(root, 'c')).toEqual([1, 1, 0]);
    expect(findConditionPathById(root, 'nope')).toBeNull();
    expect(findConditionPathById(leaf('x'), 'y')).toBeNull();
});

test('insertConditionAtPath puts leaves before groups and groups last', () => {
    const root = tree();
    expect(ids(insertConditionAtPath(root, [], leaf('n')))).toEqual([
        'a',
        'n',
        'g1',
        'd',
    ]);
    expect(ids(insertConditionAtPath(root, [], group('ng', [])))).toEqual([
        'a',
        'g1',
        'd',
        'ng',
    ]);
    const nested = insertConditionAtPath(root, [1], leaf('n'));
    expect(ids(getConditionAtPath(nested, [1]) as LogicalCondition)).toEqual([
        'b',
        'n',
        'g2',
    ]);
    expect(insertConditionAtPath(root, [0], leaf('n'))).toBe(root);
    expect(insertConditionAtPath(root, [8], leaf('n'))).toBe(root);
});

test('insertConditionBeforePath inserts at root and nested levels', () => {
    const root = tree();
    expect(ids(insertConditionBeforePath(root, [0], leaf('n')))).toEqual([
        'n',
        'a',
        'g1',
        'd',
    ]);
    expect(ids(insertConditionBeforePath(root, [2], leaf('n')))).toEqual([
        'a',
        'g1',
        'n',
        'd',
    ]);
    const nested = insertConditionBeforePath(root, [1, 1, 0], leaf('n'));
    expect(ids(getConditionAtPath(nested, [1, 1]) as LogicalCondition)).toEqual(
        ['n', 'c'],
    );
    expect(ids(getConditionAtPath(root, [1, 1]) as LogicalCondition)).toEqual([
        'c',
    ]);
});

test('insertConditionBeforePath assigns ids and ignores empty or invalid targets', () => {
    const root = tree();
    expect(insertConditionBeforePath(root, [], leaf('n'))).toBe(root);
    const res = insertConditionBeforePath(root, [1], { condition: 'entity' });
    expect((res as LogicalCondition).conditions[1].id).toBeTruthy();
    const l = leaf('x');
    expect(insertConditionBeforePath(l, [0], leaf('n'))).toBe(l);
    expect(insertConditionBeforePath(root, [0, 0], leaf('n'))).toEqual(root);
    expect(insertConditionBeforePath(root, [9, 0], leaf('n'))).toBe(root);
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
