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
    in: (actual, values) => values.some((value) => equals(actual, value)),
    not_in: (actual, values) => !values.some((value) => equals(actual, value)),
    gt: numeric((a, b) => a > b),
    gte: numeric((a, b) => a >= b),
    lt: numeric((a, b) => a < b),
    lte: numeric((a, b) => a <= b),
    between: numeric((a, min, max) => a >= min && a <= max, 2),
    contains: text((a, b) => a.includes(b)),
    starts_with: text((a, b) => a.startsWith(b)),
    ends_with: text((a, b) => a.endsWith(b)),
    // An unset value would otherwise make a pattern that matches everything
    regex: (actual, [value]) =>
        value !== undefined &&
        value !== null &&
        new RegExp(value as string).test(String(actual)),
    is_true: (actual, _, haBooleans) => isTrue(actual, haBooleans),
    is_false: (actual, _, haBooleans) => !isTrue(actual, haBooleans),
};
