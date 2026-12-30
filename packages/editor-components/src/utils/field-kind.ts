// What each kind of action field starts with, which values it accepts, its range,
// and what is wrong with a value of it. It needs no DOM.

import type { FieldDef, FieldSelector } from './field-schema.js';
import {
    DEFAULT_DURATION_UNIT,
    DURATION_UNITS,
    type DurationUnit,
    isDateText,
    isDatetimeText,
    isTimeText,
    rgbToHex,
} from './field-values.js';
import {
    acceptsString,
    constantConfig,
    durationConfig,
    isEmpty,
    isMultiple,
    isPlainObject,
    MEDIA_KEYS,
    numberConfig,
    selectOptions,
    selectorConfig,
    selectorKind,
    toList,
} from './selectors.js';
import { hasSuggestions } from './suggestions.js';

/** The kinds of field the form has a fixed-value control for. */
export type FieldKind =
    | 'boolean'
    | 'number'
    | 'text'
    | 'text_list'
    | 'select'
    | 'combobox'
    | 'entity'
    | 'date'
    | 'time'
    | 'datetime'
    | 'duration'
    | 'color'
    | 'color_temp'
    | 'constant'
    | 'checkboxes'
    | 'area'
    | 'device'
    | 'floor'
    | 'label'
    | 'suggest'
    | 'template'
    | 'media'
    | 'structured';

/** Whether the field's boxes, one or a list of them, suggest values. */
export function suggests(selector?: FieldSelector): boolean {
    return hasSuggestions(selectorKind(selector));
}

/**
 * The kind of a field, or `undefined` when it has no control for a fixed value
 * and starts on JSONata (unknown, missing and not yet supported selectors).
 */
export function fieldKind(selector?: FieldSelector): FieldKind | undefined {
    const kind = selectorKind(selector);
    const config = selectorConfig(selector);
    if (suggests(selector)) return config.multiple ? 'text_list' : 'suggest';
    switch (kind) {
        case 'boolean':
        case 'number':
            return kind;
        case 'text':
            if (config.multiple) return 'text_list';
            return config.multiline ? 'template' : 'text';
        case 'select':
            if (config.multiple) return 'checkboxes';
            return config.custom_value ? 'combobox' : 'select';
        case 'button_toggle':
            return 'select';
        case 'entity':
        case 'date':
        case 'time':
        case 'datetime':
        case 'duration':
        case 'constant':
        case 'area':
        case 'device':
        case 'floor':
        case 'label':
            return kind;
        case 'color_rgb':
            return 'color';
        case 'color_temp':
            return 'color_temp';
        case 'template':
            return 'template';
        case 'media':
            return 'media';
        case 'object':
        case 'target':
        case 'location':
        case 'file':
            return 'structured';
        default:
            return undefined;
    }
}

/** The limits of a field's value; a missing one is no limit. */
export interface FieldRange {
    min?: number;
    max?: number;
}

/** What can be wrong with a fixed value, named after its message. */
export type ValueProblem =
    | 'range'
    | 'negative'
    | 'structured'
    | 'option'
    | 'mediaId'
    | 'mediaType'
    // the control can't show the value, and no problem above says why
    | 'value';

/** The rules of one field kind. */
interface FieldKindRules {
    /** The fixed value of a field with no usable `default`. */
    start(selector?: FieldSelector): unknown;
    /** The value to store for a `value` other than `null`, or `undefined`. */
    accepts(value: unknown, selector?: FieldSelector): unknown;
    range(selector?: FieldSelector): FieldRange;
    /**
     * What the kind says about a value. It isn't empty, though a media value
     * may be.
     */
    problem(
        value: unknown,
        field: FieldDef,
        dataKeys: readonly string[],
    ): ValueProblem | undefined;
    /**
     * Whether the control shows a value it doesn't accept as it is stored, so
     * there is nothing to warn about.
     */
    shows(value: unknown): boolean;
    /** Whether a field's `default`, which may be `undefined`, can be used. */
    takesDefault(value: unknown, selector?: FieldSelector): boolean;
    /** What fills a new field with no usable `default`, if anything does. */
    prefill(selector?: FieldSelector): unknown;
}

const noRange = (): FieldRange => ({});
const noProblem = () => undefined;
const never = () => false;
const always = () => true;
const nothing = () => undefined;
/** A box writes a string, number or boolean as it is, but no list or object. */
const inNumberBox = (value: unknown) => typeof value !== 'object';

/** A number beyond one of the limits its field has. */
function rangeProblem(
    value: unknown,
    { min, max }: FieldRange,
): 'range' | undefined {
    if (typeof value !== 'number') return undefined;
    return (min !== undefined && value < min) ||
        (max !== undefined && value > max)
        ? 'range'
        : undefined;
}

/** `rangeProblem` of a number, or of the number a string writes. */
function numericRangeProblem(
    value: unknown,
    range: FieldRange,
): 'range' | undefined {
    const written = typeof value === 'string' && value.trim();
    return rangeProblem(written ? Number(value) : value, range);
}

/** Accepts the values that pass `test`, as they are. */
const acceptsIf =
    (
        test: (value: unknown, selector?: FieldSelector) => boolean,
    ): FieldKindRules['accepts'] =>
    (value, selector) =>
        test(value, selector) ? value : undefined;

const isString = (value: unknown): value is string => typeof value === 'string';

const isStringList = (value: unknown): boolean =>
    Array.isArray(value) && value.every(isString);

const acceptsAnyString = acceptsIf(isString);
const acceptsStringList = acceptsIf(isStringList);

/** A number, or a string that writes one the way it would be written back. */
const numeric: FieldKindRules['accepts'] = (value) => {
    if (typeof value === 'number') return value;
    const number = Number(value);
    return isString(value) &&
        Number.isFinite(number) &&
        String(number) === value
        ? number
        : undefined;
};

/** A kind with no range and nothing that can be wrong with its value. */
const uncheckedKind = (
    start: FieldKindRules['start'],
    accepts: FieldKindRules['accepts'],
): FieldKindRules => ({
    start,
    accepts,
    range: noRange,
    problem: noProblem,
    shows: never,
    takesDefault: always,
    prefill: nothing,
});

const emptyText = uncheckedKind(() => '', acceptsAnyString);
/** A box that shows only the text `test` passes, and no text at all. */
const dateTime = (test: (text: string) => boolean) =>
    uncheckedKind(
        () => '',
        acceptsIf((value) => isString(value) && (value === '' || test(value))),
    );
/** A picker that holds one id, or a list of them. */
const picker = uncheckedKind(
    (selector) => (isMultiple(selector) ? [] : ''),
    acceptsIf((value, selector) =>
        isMultiple(selector) ? isStringList(value) : isString(value),
    ),
);

/** Whether a dropdown offers `value`; one with no options holds any. */
function offersOption(selector: FieldSelector | undefined, value: unknown) {
    const options = selectOptions(selector);
    return !options.length || options.some((o) => o.value === String(value));
}

const firstOption = (selector?: FieldSelector): string | undefined =>
    selectOptions(selector)[0]?.value;

/** Mired unless the selector says kelvin, as in Home Assistant. */
export function colorTempUnit(selector?: FieldSelector): 'mired' | 'kelvin' {
    return selectorConfig(selector).unit === 'kelvin' ? 'kelvin' : 'mired';
}

/** The `min_mireds` and `max_mireds` keys stand in only in mired. */
function colorTempRange(selector?: FieldSelector): FieldRange {
    const config = selectorConfig(selector);
    const mireds = colorTempUnit(selector) === 'mired';
    return {
        min: (config.min ?? (mireds ? config.min_mireds : undefined)) as
            number | undefined,
        max: (config.max ?? (mireds ? config.max_mireds : undefined)) as
            number | undefined,
    };
}

/**
 * The part a fixed media value lacks: Home Assistant mostly wants both its
 * content ID and its content type. The data's keys complete a `media` field.
 */
function missingMediaPart(
    field: FieldDef,
    value: unknown,
    dataKeys: readonly string[],
): 'mediaId' | 'mediaType' | undefined {
    if (dataKeys.includes(field.name)) return undefined;
    const media = (isPlainObject(value) ? value : {}) as Record<
        string,
        unknown
    >;
    const lacks = (key: string) =>
        isEmpty(media[key]) &&
        !(field.name === 'media' && dataKeys.includes(key));
    const [id, type] = MEDIA_KEYS;
    if (lacks(id)) return 'mediaId';
    if (!field.mediaTypeOptional && lacks(type)) return 'mediaType';
    return undefined;
}

const FIELD_KINDS: Record<FieldKind, FieldKindRules> = {
    boolean: uncheckedKind(
        () => false,
        acceptsIf((value) => typeof value === 'boolean'),
    ),
    number: {
        start: (selector) => {
            const { min } = numberConfig(selector);
            return typeof min === 'number' ? min : 0;
        },
        accepts: numeric,
        range: (selector) => {
            const { min, max } = numberConfig(selector);
            return { min, max };
        },
        problem: (value, { selector }) =>
            numericRangeProblem(value, numberConfig(selector)),
        shows: inNumberBox,
        takesDefault: always,
        prefill: nothing,
    },
    text: emptyText,
    text_list: uncheckedKind(() => [], acceptsStringList),
    select: {
        start: (selector) => firstOption(selector) ?? '',
        // a string names an option by its text; another value has to be its own
        accepts: acceptsIf((value, selector) =>
            selectOptions(selector).some((o) =>
                isString(value) ? o.value === value : o.raw === value,
            ),
        ),
        range: noRange,
        problem: (value, { selector }) =>
            offersOption(selector, value) ? undefined : 'option',
        shows: never,
        // some integrations ship a default their action refuses
        takesDefault: (value, selector) => offersOption(selector, value),
        prefill: firstOption,
    },
    combobox: emptyText,
    entity: picker,
    date: dateTime(isDateText),
    time: dateTime(isTimeText),
    datetime: dateTime(isDatetimeText),
    duration: {
        start: () => ({ [DEFAULT_DURATION_UNIT]: 0 }),
        accepts: acceptsIf(
            (value) =>
                isPlainObject(value) &&
                Object.entries(value).every(
                    ([unit, amount]) =>
                        DURATION_UNITS.includes(unit as DurationUnit) &&
                        typeof amount === 'number',
                ),
        ),
        range: noRange,
        problem: (value, { selector }) =>
            !durationConfig(selector).allowNegative &&
            Object.values(value ?? {}).some(
                (n) => typeof n === 'number' && n < 0,
            )
                ? 'negative'
                : undefined,
        shows: never,
        takesDefault: always,
        prefill: nothing,
    },
    color: uncheckedKind(
        () => [255, 255, 255],
        acceptsIf((value) => rgbToHex(value) !== undefined),
    ),
    color_temp: {
        start: (selector) => {
            const { min } = colorTempRange(selector);
            if (typeof min === 'number') return min;
            return colorTempUnit(selector) === 'mired' ? 153 : 2000;
        },
        accepts: numeric,
        range: colorTempRange,
        problem: (value, { selector }) =>
            numericRangeProblem(value, colorTempRange(selector)),
        shows: inNumberBox,
        takesDefault: always,
        prefill: nothing,
    },
    // the control shows the constant, so another value would be hidden
    constant: uncheckedKind(
        (selector) => constantConfig(selector).value,
        acceptsIf(
            (value, selector) => value === constantConfig(selector).value,
        ),
    ),
    checkboxes: uncheckedKind(
        () => [],
        acceptsIf((value, selector) => {
            if (selectorConfig(selector).custom_value) {
                return isStringList(value);
            }
            const options = selectOptions(selector);
            return (
                Array.isArray(value) &&
                value.every((item) => options.some((o) => o.raw === item))
            );
        }),
    ),
    area: picker,
    device: picker,
    floor: picker,
    label: picker,
    suggest: emptyText,
    template: emptyText,
    media: {
        start: (selector) => (isMultiple(selector) ? [] : {}),
        accepts: acceptsIf(
            (value, selector) =>
                isPlainObject(value) ||
                (isMultiple(selector) &&
                    Array.isArray(value) &&
                    value.every(isPlainObject)),
        ),
        range: noRange,
        problem: (value, field, dataKeys) => {
            const rows = isMultiple(field.selector) ? toList(value) : [value];
            return rows
                .map((row) => missingMediaPart(field, row, dataKeys))
                .find(Boolean);
        },
        shows: never,
        takesDefault: always,
        prefill: nothing,
    },
    structured: {
        start: () => ({}),
        // an object field takes anything, another one an object
        accepts: acceptsIf(
            (value, selector) =>
                acceptsString(selector) || isPlainObject(value),
        ),
        range: noRange,
        // text that did not parse is kept as typed, as a string; an object
        // field may hold a string on purpose
        problem: (value, { selector }) =>
            typeof value === 'string' && !acceptsString(selector)
                ? 'structured'
                : undefined,
        // the JSON box writes any value out
        shows: () => true,
        takesDefault: always,
        prefill: nothing,
    },
};

function rulesOf(selector?: FieldSelector): FieldKindRules | undefined {
    const kind = fieldKind(selector);
    return kind && FIELD_KINDS[kind];
}

/** The field's `default`, unless its kind can't use it. */
function usableDefault({ selector, default: preset }: FieldDef): unknown {
    const rules = rulesOf(selector);
    return !rules || rules.takesDefault(preset, selector) ? preset : undefined;
}

/** The fixed value a field starts with when ticked, or picked on a new action. */
export function startingValue(field: FieldDef): unknown {
    const preset = usableDefault(field);
    if (preset !== undefined) return preset;
    const rules = rulesOf(field.selector);
    return rules ? rules.start(field.selector) : '';
}

/**
 * What a new field is filled with before the user touches it: its `default`,
 * else the first option of a dropdown. `undefined` when it starts empty.
 */
export function initialValue(field: FieldDef): unknown {
    const preset = usableDefault(field);
    if (preset !== undefined) return preset;
    return rulesOf(field.selector)?.prefill(field.selector);
}

/** The range a field's control shows and its value is checked against. */
export function fieldRange(selector?: FieldSelector): FieldRange {
    return rulesOf(selector)?.range(selector) ?? {};
}

/**
 * The value to store for `value`, when the field's control can show it and the
 * node sends the same call, else `undefined`. A field without a kind holds any
 * value as JSONata. `null` is never accepted.
 */
export function accepts(
    field: { selector?: FieldSelector; stringOrList?: boolean },
    value: unknown,
): unknown {
    if (value === null || value === undefined) return undefined;
    const { selector } = field;
    // a string is one value for a field that takes several: it isn't split
    if (isMultiple(selector) && isString(value)) {
        return field.stringOrList ? value : undefined;
    }
    const rules = rulesOf(selector);
    return rules ? rules.accepts(value, selector) : value;
}

/**
 * What is wrong with a fixed value of the field, one thing at most. An empty
 * value is never one the field can't show, and neither is one its control
 * shows as stored, though `accepts` turns it away.
 */
export function valueProblem(
    field: FieldDef,
    value: unknown,
    dataKeys: readonly string[] = [],
): ValueProblem | undefined {
    const rules = rulesOf(field.selector);
    const problem = rules?.problem(value, field, dataKeys);
    if (problem || isEmpty(value) || rules?.shows(value)) return problem;
    return accepts(field, value) === undefined ? 'value' : undefined;
}
