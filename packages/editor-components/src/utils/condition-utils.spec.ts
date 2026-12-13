import { expect, test } from 'vitest';

import {
    generateId,
    getLogicalGroupAtPath,
    LogicalCondition,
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
