import { isHaBoolean } from '../../helpers/utils';
import { Operator } from './types';

type OperatorTest = (
    actual: unknown,
    values: unknown[],
    haBooleans: string[],
) => boolean;

const isTrue = (value: unknown, haBooleans: string[]): boolean =>
    value === true || isHaBoolean(value, haBooleans);

const equals = (actual: unknown, expected: unknown): boolean =>
    typeof expected === 'number'
        ? Number(actual) === expected
        : actual === expected;

/**
 * Text that was looked up (msg, flow, global, entity or JSONata) rather than typed
 * into the node. `in` matches a part of it, as If State did.
 */
export class LookedUpText {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}

/** A value that resolved to a list counts as each of its items. */
const isOneOf = (actual: unknown, values: unknown[]): boolean =>
    values
        .flat()
        .some((value) =>
            value instanceof LookedUpText
                ? value.text.includes(String(actual))
                : equals(actual, value),
        );

/** Both sides are numbers; a side that isn't finite fails. */
const numeric =
    (test: (actual: number, ...expected: number[]) => boolean, arity = 1) =>
    (actual: unknown, values: unknown[]): boolean => {
        const numbers = [actual, ...values.slice(0, arity)].map(Number);
        if (numbers.length <= arity || !numbers.every(Number.isFinite)) {
            return false;
        }
        const [a, ...expected] = numbers;
        return test(a, ...expected);
    };

/** An empty value fails. */
const text =
    (test: (actual: string, expected: string) => boolean) =>
    (actual: unknown, [value]: unknown[]): boolean => {
        const expected = String(value ?? '');
        return expected !== '' && test(String(actual), expected);
    };

export const operators: Record<Operator, OperatorTest> = {
    is: (actual, [value]) => equals(actual, value),
    is_not: (actual, [value]) => !equals(actual, value),
    in: (actual, values) => isOneOf(actual, values),
    not_in: (actual, values) => !isOneOf(actual, values),
    gt: numeric((a, b) => a > b),
    gte: numeric((a, b) => a >= b),
    lt: numeric((a, b) => a < b),
    lte: numeric((a, b) => a <= b),
    between: numeric((a, min, max) => a >= min && a <= max, 2),
    contains: text((a, b) => a.includes(b)),
    does_not_contain: text((a, b) => !a.includes(b)),
    starts_with: text((a, b) => a.startsWith(b)),
    ends_with: text((a, b) => a.endsWith(b)),
    regex: text((a, pattern) => new RegExp(pattern).test(a)),
    is_true: (actual, _, haBooleans) => isTrue(actual, haBooleans),
    is_false: (actual, _, haBooleans) => !isTrue(actual, haBooleans),
    // A missing subject has already failed, so these only see a real value
    is_null: (actual) => actual === null,
    is_not_null: (actual) => actual !== null,
    /** The value is the group's members, looked up by the evaluator. */
    in_group: (actual, [members]) =>
        Array.isArray(members) && members.includes(actual),
    is_set: (actual) => Boolean(actual),
};
