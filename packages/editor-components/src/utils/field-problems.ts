// The problems the field form finds in its own value. The host decides which
// of them make a node invalid.

import { type FieldKind, fieldKind, valueProblem } from './field-kind.js';
import {
    type FieldDef,
    type FieldSection,
    type FieldSelector,
    type FieldValue,
    FIXED_VALUE,
    hasIncludeCheckbox,
    JSONATA,
    mediaIsEditable,
    mediaListIsEditable,
} from './field-schema.js';
import {
    isEmpty,
    isMultiple,
    MEDIA_KEYS,
    takesMediaKeys,
} from './selectors.js';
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

/** A fixed media value that holds no content ID is as empty as no value. */
function noMediaId(
    field: { selector?: FieldSelector },
    entry: { type: string; value?: unknown },
): boolean {
    if (entry.type !== FIXED_VALUE || fieldKind(field.selector) !== 'media') {
        return false;
    }
    const value = entry.value as Record<string, unknown> | null | undefined;
    const [id] = MEDIA_KEYS;
    return isEmpty(value?.[id]);
}

/** How much of a stored value a warning quotes. */
const QUOTED_LENGTH = 60;

/** The kinds whose control writes text, and shows a number or boolean as it. */
const TEXT_KINDS: readonly (FieldKind | undefined)[] = [
    'text',
    'text_list',
    'template',
    'select',
    'combobox',
    'suggest',
];

/** What the warning of a value its control doesn't take says is wrong. */
function unshownWording(field: FieldDef, value: unknown) {
    const kind = fieldKind(field.selector);
    // these controls can't overwrite every value they're given
    if (kind === 'constant' || kind === 'checkboxes') return 'fixed';
    if (isMultiple(field.selector) && typeof value === 'string') return 'text';
    if (kind === 'color') return 'color';
    if (TEXT_KINDS.includes(kind)) {
        if (typeof value === 'number') return 'number';
        if (typeof value === 'boolean') return 'boolean';
    }
    return 'value';
}

/**
 * The warning quotes the value, which the control may not show, and says what
 * to do about it.
 */
function unshownMessage(field: FieldDef, value: unknown): string {
    const json = JSON.stringify(value);
    const wording = unshownWording(field, value);
    const key = hasIncludeCheckbox(field) ? wording : `${wording}Required`;
    return t(`fieldForm.problem.${key}`, {
        value:
            json.length > QUOTED_LENGTH
                ? `${json.slice(0, QUOTED_LENGTH)}…`
                : json,
    });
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
                fieldKind(field.selector) === 'media';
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
            const addValueProblem = () => {
                const problem = valueProblem(field, entry.value, dataKeys);
                if (!problem) return;
                add(
                    'value',
                    problem === 'value'
                        ? unshownMessage(field, entry.value)
                        : t(`fieldForm.problem.${problem}`),
                );
            };
            if (media) {
                addValueProblem();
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
            if (entry.type === FIXED_VALUE) addValueProblem();
        }
    }
    return problems;
}
