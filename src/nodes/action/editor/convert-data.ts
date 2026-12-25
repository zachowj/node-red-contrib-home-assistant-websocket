import {
    constantConfig,
    type FieldDef,
    type FieldSection,
    type FieldValue,
    FIXED_VALUE,
    fixedEntryFor,
    isMultiple,
    isPlainObject,
    selectOptions,
    selectorKind,
    widgetFor,
} from '@ha-websocket/editor-components/field-schema';
import {
    DURATION_UNITS,
    type DurationUnit,
    rgbToHex,
} from '@ha-websocket/editor-components/field-values';

import { ACTION_QUIRKS } from '../quirks';
import { fieldsByName, isTemplated } from './import-action';

/** The keys Home Assistant splits a `media` object into. */
const MEDIA_KEYS = ['media_content_id', 'media_content_type'];

export interface ConvertContext {
    /** The fields of the picked action, `undefined` when none are known. */
    schema: FieldSection[] | undefined;
    /** What the field form holds. */
    fields: FieldValue;
    /** `domain.service`, for what is particular to it. */
    action: string;
    /** The node renders its data with `<%` and `%>`. */
    altTags?: boolean;
}

export type ConvertResult =
    | { ok: true; fields: FieldValue; data: string }
    /** `parse`: Data isn't JSON. `nothing`: no key can move. */
    | { ok: false; reason: 'parse' | 'nothing' };

const isString = (value: unknown): value is string => typeof value === 'string';

/** Whether the node may change `value` before it sends it. */
function isRendered(value: unknown, altTags?: boolean): boolean {
    return (
        isTemplated(value) ||
        Boolean(altTags && JSON.stringify(value).includes('<%'))
    );
}

/**
 * The value the field takes for a `value` of Data, so that the node sends the
 * same, or `undefined` when the field has no way to.
 */
function valueFor(field: FieldDef, value: unknown): unknown {
    const widget = widgetFor(field.selector);
    const multiple = isMultiple(field.selector);
    // a string is one value: it isn't split on commas
    if (multiple && isString(value)) return undefined;
    const options = () => selectOptions(field.selector);
    const isOption = (item: unknown) => options().some((o) => o.raw === item);

    switch (widget) {
        // no widget: the form holds it as an expression
        case undefined:
            return value;
        case 'boolean':
            return typeof value === 'boolean' ? value : undefined;
        case 'number':
        case 'color_temp': {
            if (typeof value === 'number') return value;
            const number = Number(value);
            return isString(value) &&
                Number.isFinite(number) &&
                String(number) === value
                ? number
                : undefined;
        }
        case 'select':
            return options().some((o) =>
                isString(value) ? o.value === value : o.raw === value,
            )
                ? value
                : undefined;
        case 'checkboxes': {
            const custom = Boolean(
                (field.selector?.select as { custom_value?: boolean })
                    .custom_value,
            );
            return Array.isArray(value) &&
                value.every((item) =>
                    custom ? isString(item) : isOption(item),
                )
                ? value
                : undefined;
        }
        case 'text_list':
            return Array.isArray(value) && value.every(isString)
                ? value
                : undefined;
        case 'entity':
        case 'area':
        case 'device':
        case 'floor':
        case 'label':
            if (!multiple) return isString(value) ? value : undefined;
            return Array.isArray(value) && value.every(isString)
                ? value
                : undefined;
        case 'constant':
            // the form shows the constant, so another value would be hidden
            return value === constantConfig(field.selector).value
                ? value
                : undefined;
        case 'duration':
            return isPlainObject(value) &&
                Object.entries(value).every(
                    ([unit, amount]) =>
                        DURATION_UNITS.includes(unit as DurationUnit) &&
                        typeof amount === 'number',
                )
                ? value
                : undefined;
        case 'color':
            return rgbToHex(value) ? value : undefined;
        case 'media':
            if (isPlainObject(value)) return value;
            return multiple &&
                Array.isArray(value) &&
                value.every(isPlainObject)
                ? value
                : undefined;
        case 'structured':
            if (selectorKind(field.selector) === 'object') return value;
            return isPlainObject(value) ? value : undefined;
        default:
            return isString(value) ? value : undefined;
    }
}

/**
 * The `media` object that Data's `media_content_id` and `media_content_type`
 * make, with what the field holds for the one Data lacks. `undefined` unless
 * that gives both.
 */
function mediaFor(
    data: Record<string, unknown>,
    known: Map<string, FieldDef>,
    { fields, altTags }: ConvertContext,
): Record<string, unknown> | undefined {
    const field = known.get('media');
    if (
        !field ||
        selectorKind(field.selector) !== 'media' ||
        isMultiple(field.selector) ||
        // Home Assistant rejects a call with both forms; leave it as it is
        'media' in data ||
        !MEDIA_KEYS.some((key) => key in data)
    ) {
        return undefined;
    }
    const entry = fields.media;
    const current =
        entry?.type === FIXED_VALUE && isPlainObject(entry.value)
            ? entry.value
            : {};
    const media: Record<string, unknown> = {};
    for (const key of MEDIA_KEYS) {
        const value = key in data ? data[key] : current[key];
        if (!isString(value) || !value) return undefined;
        if (key in data && isRendered(value, altTags)) return undefined;
        media[key] = value;
    }
    return media;
}

/**
 * Moves each key of JSON Data that can move without changing the call into the
 * field of its name; the others stay in Data.
 */
export function convertData(
    data: string,
    context: ConvertContext,
): ConvertResult {
    let parsed: unknown;
    try {
        parsed = JSON.parse(data);
    } catch {
        return { ok: false, reason: 'parse' };
    }
    if (!isPlainObject(parsed)) return { ok: false, reason: 'nothing' };

    const known = fieldsByName(context.schema);
    const single = ACTION_QUIRKS[context.action]?.singleValue ?? [];
    const moved: FieldValue = {};
    const left: [string, unknown][] = [];

    const media = mediaFor(parsed, known, context);
    if (media) moved.media = { type: FIXED_VALUE, value: media };

    for (const [key, value] of Object.entries(parsed)) {
        if (media && MEDIA_KEYS.includes(key)) continue;
        const field = known.get(key);
        // the form sends a one-item list of these as the item itself
        const unwrapped =
            single.includes(key) && Array.isArray(value) && value.length === 1;
        // beside one of the two keys, moving `media` would let the key win
        const clashes =
            key === 'media' &&
            selectorKind(field?.selector) === 'media' &&
            MEDIA_KEYS.some((name) => name in (parsed as object));
        const fixed =
            field &&
            value !== null &&
            !unwrapped &&
            !clashes &&
            !isRendered(value, context.altTags)
                ? valueFor(field, value)
                : undefined;
        if (field && fixed !== undefined) {
            moved[key] = fixedEntryFor(field, fixed);
        } else {
            left.push([key, value]);
        }
    }

    if (!Object.keys(moved).length) return { ok: false, reason: 'nothing' };
    return {
        ok: true,
        fields: { ...context.fields, ...moved },
        data: left.length
            ? JSON.stringify(Object.fromEntries(left), null, 2)
            : '',
    };
}
