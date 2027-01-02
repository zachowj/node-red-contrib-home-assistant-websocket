import { ComparatorType } from '../../const';
import { isBoolean, isString } from '../../helpers/assert';

/** A list's items are whole values, and a text is split on its commas. */
function isAnyOf(
    actual: string | unknown[],
    list: string | unknown[],
): boolean {
    const values: unknown[] = Array.isArray(list)
        ? list.map((item) => (typeof item === 'number' ? String(item) : item))
        : list.split(',').map((s) => s.trim());
    return [actual].flat().some((item) => values.includes(item));
}

/** Both sides as numbers; a `null` or a blank or other text fails. */
function inOrder(
    a: unknown,
    b: unknown,
    test: (a: number, b: number) => boolean,
): boolean {
    const isNumeric = (value: unknown) =>
        isString(value) &&
        value.trim() !== '' &&
        Number.isFinite(Number(value));
    return isNumeric(a) && isNumeric(b) && test(Number(a), Number(b));
}

export function simpleComparison(
    operator: ComparatorType,
    a: unknown,
    b?: unknown,
    c?: unknown,
): boolean {
    switch (operator) {
        /**
         * Compares two values for equality using loose comparison (`==`).
         *
         * @param a - The first value to compare.
         * @param b - The second value to compare.
         * @returns `true` if the values are loosely equal, otherwise `false`.
         */
        case ComparatorType.Is:
            return a === b;

        /**
         * Determines whether two values are not equal using loose inequality (`!=`).
         *
         * @param a - The first value to compare.
         * @param b - The second value to compare.
         * @returns `true` if the values are not equal (using loose comparison), otherwise `false`.
         */
        case ComparatorType.IsNot:
            return a !== b;

        /**
         * Whether the text `a` has the text `b` in it, or the list `a` has `b`
         * as an item. An empty `b` is in no text.
         */
        case ComparatorType.Contains:
            if (Array.isArray(a)) return a.includes(b);
            return isString(a) && isString(b) && b !== '' && a.includes(b);

        /** The opposite of `Contains`. A `null` text has nothing in it. */
        case ComparatorType.DoesNotContain:
            if (Array.isArray(a)) return !a.includes(b);
            return (
                (isString(a) || a === null) &&
                isString(b) &&
                b !== '' &&
                !a?.includes(b)
            );

        /**
         * Whether `a` is one of the values of `b`, a list or a comma-separated
         * text. A list `a` passes when one of its items is.
         */
        case ComparatorType.Includes:
            return (
                (isString(a) || Array.isArray(a)) &&
                (isString(b) || Array.isArray(b)) &&
                isAnyOf(a, b)
            );

        /** The opposite of `Includes`. */
        case ComparatorType.DoesNotInclude:
            return (
                (isString(a) || Array.isArray(a)) &&
                (isString(b) || Array.isArray(b)) &&
                !isAnyOf(a, b)
            );

        /* Checks if a string starts with another string.
         * a is the string to check
         * b is the prefix to check
         */
        case ComparatorType.StartsWith:
            return isString(a) && isString(b) && a.startsWith(b);

        case ComparatorType.IsGreaterThan:
            return inOrder(a, b, (x, y) => x > y);

        case ComparatorType.IsGreaterThanOrEqual:
            return inOrder(a, b, (x, y) => x >= y);

        case ComparatorType.IsLessThan:
            return inOrder(a, b, (x, y) => x < y);

        case ComparatorType.IsLessThanOrEqual:
            return inOrder(a, b, (x, y) => x <= y);

        case ComparatorType.IsNull:
            return a === null;

        case ComparatorType.IsNotNull:
            return a !== null;

        case ComparatorType.IsTrue:
            return a === true;

        case ComparatorType.IsFalse:
            return a === false;

        /**
         * Tests whether a given string matches a regular expression pattern.
         *
         * @param a - The string to test against the regular expression.
         * @param b - The regular expression pattern as a string.
         * @param c - If true, the regular expression is case-insensitive.
         * @returns `true` if `a` matches the pattern `b` (with optional case-insensitivity), otherwise `false`.
         */
        case ComparatorType.Regex:
            return (
                isString(a) &&
                isString(b) &&
                isBoolean(c) &&
                new RegExp(b, c ? 'i' : '').test(a)
            );

        default:
            throw new Error(`Unknown comparator type: ${operator}`);
    }
}
