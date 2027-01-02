import type { Operator } from './types';

/**
 * How many values each operator takes, in the editor's order; `'many'` is one
 * or more. The editor and the server both read it.
 */
export const operatorValueCounts = {
    is: 1,
    is_not: 1,
    gt: 1,
    gte: 1,
    lt: 1,
    lte: 1,
    between: 2,
    in: 'many',
    not_in: 'many',
    contains: 1,
    does_not_contain: 1,
    starts_with: 1,
    ends_with: 1,
    regex: 1,
    is_true: 0,
    is_false: 0,
    is_null: 0,
    is_not_null: 0,
    in_group: 1,
    is_set: 0,
} as const satisfies Record<Operator, number | 'many'>;

/** A cast would turn `null` into a value, so these test the value as it is. */
export const isNullCheck = (operator?: string): boolean =>
    operator === 'is_null' || operator === 'is_not_null';
