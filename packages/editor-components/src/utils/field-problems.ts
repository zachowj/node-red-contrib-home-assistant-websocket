// The problems the field form finds in its own value. The host decides which
// of them make a node invalid.

import {
    acceptsString,
    durationConfig,
    type FieldSection,
    type FieldSelector,
    type FieldValue,
    FIXED_VALUE,
    isMultiple,
    JSONATA,
    MEDIA_KEYS,
    mediaIsEditable,
    mediaListIsEditable,
    numberConfig,
    selectOptions,
    takesMediaKeys,
    toList,
    widgetFor,
} from './field-schema.js';
import { t } from './translate.js';

export type FieldProblemKind = 'required' | 'value' | 'expression';

export interface FieldProblem {
    name: string;
    kind: FieldProblemKind;
    message: string;
}

export interface FieldProblemOptions {
    /** The keys the node's data sets; a required field they set is covered. */
    dataKeys?: readonly string[];
    /**
     * Fields the editor hides (the targets do not support them), which are
     * not reported unless included. HaFieldForm needs it, since a required
     * field the user cannot see cannot be fixed.
     */
    hidden?: ReadonlySet<string>;
}

const CLOSERS: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

/** Whether the brackets pair up and the quotes close. It parses nothing. */
export function expressionIsBalanced(expression: string): boolean {
    const stack: string[] = [];
    let quote = '';
    for (let i = 0; i < expression.length; i++) {
        const char = expression[i];
        if (quote) {
            if (char === '\\') i++;
            else if (char === quote) quote = '';
        } else if (char === '"' || char === "'" || char === '`') {
            quote = char;
        } else if ('([{'.includes(char)) {
            stack.push(char);
        } else if (char in CLOSERS) {
            if (stack.pop() !== CLOSERS[char]) return false;
        }
    }
    return !quote && stack.length === 0;
}

/**
 * Whether the node's data sets a field: it holds the field's key or, for the
 * `media` field, one of its two keys. Home Assistant takes a media pick as one
 * `media` object or as `media_content_id` and `media_content_type`.
 */
export function dataSets(
    dataKeys: readonly string[],
    field: { name: string; selector?: FieldSelector },
): boolean {
    return (
        dataKeys.includes(field.name) ||
        (takesMediaKeys(field) &&
            MEDIA_KEYS.some((key) => dataKeys.includes(key)))
    );
}

/**
 * The part a fixed media value lacks: Home Assistant mostly wants both its
 * content ID and its content type. The data's keys complete a `media` field.
 */
function missingMediaPart(
    field: FieldSection['fields'][number],
    value: unknown,
    dataKeys: readonly string[],
): 'mediaId' | 'mediaType' | undefined {
    if (dataKeys.includes(field.name)) return undefined;
    const media = (value ?? {}) as Record<string, unknown>;
    const lacks = (key: string) =>
        isEmpty(media[key]) &&
        !(field.name === 'media' && dataKeys.includes(key));
    if (lacks('media_content_id')) return 'mediaId';
    if (!field.mediaTypeOptional && lacks('media_content_type')) {
        return 'mediaType';
    }
    return undefined;
}

/** A fixed media value that holds no content ID is as empty as no value. */
function noMediaId(
    field: { selector?: FieldSelector },
    entry: { type: string; value?: unknown },
): boolean {
    if (entry.type !== FIXED_VALUE || widgetFor(field.selector) !== 'media') {
        return false;
    }
    const value = entry.value as Record<string, unknown> | null | undefined;
    return isEmpty(value?.media_content_id);
}

function isEmpty(value: unknown): boolean {
    return (
        value === undefined ||
        value === null ||
        value === '' ||
        (Array.isArray(value) && value.length === 0)
    );
}

/** What is wrong with the form's value, field by field. */
export function fieldProblems(
    schema: readonly FieldSection[],
    value: FieldValue,
    { dataKeys = [], hidden }: FieldProblemOptions = {},
): FieldProblem[] {
    const problems: FieldProblem[] = [];
    for (const section of schema) {
        for (const field of section.fields) {
            const entry = value[field.name];
            if (!entry && hidden?.has(field.name)) continue;
            const add = (kind: FieldProblemKind, message: string) =>
                problems.push({ name: field.name, kind, message });

            const media =
                entry?.type === FIXED_VALUE &&
                widgetFor(field.selector) === 'media';
            const list = media && isMultiple(field.selector);
            const editable = list ? mediaListIsEditable : mediaIsEditable;
            // the form shows such a value and leaves it to the user
            if (media && !editable(entry.value)) continue;

            // a list with rows has a value: what a row lacks is warned about
            if (
                !entry ||
                isEmpty(entry.value) ||
                (!list && noMediaId(field, entry))
            ) {
                if (field.required && !dataSets(dataKeys, field)) {
                    add('required', t('fieldForm.problem.required'));
                    continue;
                }
                if (!media) continue;
            }
            if (media) {
                const rows = list ? toList(entry.value) : [entry.value];
                const part = rows
                    .map((row) => missingMediaPart(field, row, dataKeys))
                    .find(Boolean);
                if (part) add('value', t(`fieldForm.problem.${part}`));
                continue;
            }
            if (entry.type === JSONATA) {
                if (
                    typeof entry.value === 'string' &&
                    !expressionIsBalanced(entry.value)
                ) {
                    add('expression', t('fieldForm.problem.expression'));
                }
                continue;
            }
            if (entry.type !== FIXED_VALUE) continue;

            const widget = widgetFor(field.selector);
            if (widget === 'number' && typeof entry.value === 'number') {
                const { min, max } = numberConfig(field.selector);
                if (
                    (min !== undefined && entry.value < min) ||
                    (max !== undefined && entry.value > max)
                ) {
                    add('value', t('fieldForm.problem.range'));
                }
            } else if (widget === 'duration') {
                const { allowNegative } = durationConfig(field.selector);
                if (
                    !allowNegative &&
                    Object.values(entry.value ?? {}).some(
                        (n) => typeof n === 'number' && n < 0,
                    )
                ) {
                    add('value', t('fieldForm.problem.negative'));
                }
            } else if (widget === 'structured') {
                // text that did not parse is kept as typed, as a string; an
                // object field may hold a string on purpose
                if (
                    typeof entry.value === 'string' &&
                    !acceptsString(field.selector)
                ) {
                    add('value', t('fieldForm.problem.structured'));
                }
            } else if (widget === 'select') {
                const options = selectOptions(field.selector);
                if (
                    options.length &&
                    !options.some((o) => o.value === String(entry.value))
                ) {
                    add('value', t('fieldForm.problem.option'));
                }
            }
        }
    }
    return problems;
}
