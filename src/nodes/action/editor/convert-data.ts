import { fieldKind } from '@ha-websocket/editor-components/field-kind';
import {
    constantConfig,
    type FieldDef,
    type FieldEntry,
    type FieldSection,
    type FieldValue,
    FIXED_VALUE,
    fixedEntryFor,
    isMultiple,
    isPlainObject,
    JSONATA,
    MEDIA_KEYS,
    selectOptions,
    selectorKind,
    takesMediaKeys,
} from '@ha-websocket/editor-components/field-schema';
import {
    DURATION_UNITS,
    type DurationUnit,
    rgbToHex,
} from '@ha-websocket/editor-components/field-values';

import { ACTION_QUIRKS } from '../quirks';
import type { Jsonata } from './data-keys';
import { fieldsByName, isTemplated } from './import-action';
import {
    Expression,
    namesMsg,
    type SplitEntry,
    splitExpression,
} from './split-expression';

export interface ConvertContext {
    /** The fields of the picked action, `undefined` when none are known. */
    schema: FieldSection[] | undefined;
    /** What the field form holds. */
    fields: FieldValue;
    /** `domain.service`, for what is particular to it. */
    action: string;
    /** The node renders its data with `<%` and `%>`. */
    altTags?: boolean;
    /** Node-RED's parser, when Data is a JSONata expression. */
    jsonata?: Jsonata;
}

export type ConvertResult =
    | { ok: true; fields: FieldValue; data: string }
    /**
     * `parse`, `parseJsonata`: Data isn't JSON, or isn't JSONata. `notObject`:
     * the expression isn't a plain object literal. `assigns`: it assigns a
     * variable, which another value may read. `nothing`: no key can move.
     */
    | {
          ok: false;
          reason:
              'parse' | 'parseJsonata' | 'notObject' | 'assigns' | 'nothing';
      };

/** The Data being moved, and what deciding about each of its keys takes. */
interface Move extends ConvertContext {
    data: Record<string, unknown>;
    /** The action's fields by name. */
    known: Map<string, FieldDef>;
    /** Keys that have to stay in Data, whatever their value. */
    held: ReadonlySet<string>;
}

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
    const kind = fieldKind(field.selector);
    const multiple = isMultiple(field.selector);
    // a string is one value: it isn't split on commas
    if (multiple && isString(value)) return undefined;
    const options = () => selectOptions(field.selector);
    const isOption = (item: unknown) => options().some((o) => o.raw === item);

    switch (kind) {
        // no field kind: the form holds it as an expression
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
function mediaFor({
    data,
    known,
    held,
    fields,
    altTags,
}: Move): Record<string, unknown> | undefined {
    const field = known.get('media');
    if (
        !field ||
        !takesMediaKeys(field) ||
        isMultiple(field.selector) ||
        // Home Assistant rejects a call with both forms; leave it as it is
        'media' in data ||
        !MEDIA_KEYS.some((key) => key in data) ||
        MEDIA_KEYS.some((key) => held.has(key))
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
 * The entry that sends `value` from the field of its key, or `undefined` when
 * the key has to stay in Data.
 */
function entryFor(
    key: string,
    { data, known, held, action, altTags }: Move,
): FieldEntry | undefined {
    const field = known.get(key);
    if (!field || held.has(key)) return undefined;
    const value = data[key];
    const single = ACTION_QUIRKS[action]?.singleValue?.includes(key);
    // beside one of the two keys, moving `media` would let the key win
    if (takesMediaKeys(field) && MEDIA_KEYS.some((name) => name in data)) {
        return undefined;
    }
    if (value instanceof Expression) {
        // it may yield a one-item list, which the form sends as the item
        return single ? undefined : { type: JSONATA, value: value.source };
    }
    // the form sends a one-item list of these as the item itself
    const unwrapped = single && Array.isArray(value) && value.length === 1;
    if (value === null || unwrapped || isRendered(value, altTags)) {
        return undefined;
    }
    const fixed = valueFor(field, value);
    return fixed === undefined ? undefined : fixedEntryFor(field, fixed);
}

/** The fields `data` fills, and the keys that have to stay in it. */
function moveKeys(
    data: Record<string, unknown>,
    context: ConvertContext,
    held: ReadonlySet<string> = new Set(),
) {
    const known = fieldsByName(context.schema);
    const move: Move = { ...context, data, known, held };
    const moved: FieldValue = {};
    const left: string[] = [];

    const media = mediaFor(move);
    if (media) moved.media = { type: FIXED_VALUE, value: media };

    for (const key of Object.keys(data)) {
        if (media && MEDIA_KEYS.includes(key)) continue;
        const entry = entryFor(key, move);
        if (entry) moved[key] = entry;
        else left.push(key);
    }
    return { moved, left };
}

/**
 * `moveKeys` for the pairs of an expression, and the expression that is left.
 * Neither it nor a moved piece may run against another input than the whole
 * did (see `namesMsg`); what is written out doesn't read its input.
 */
function movePairs(
    data: string,
    entries: SplitEntry[],
    join: (pairs: string[]) => string,
    context: ConvertContext,
) {
    const values = Object.fromEntries(entries.map((e) => [e.key, e.value]));
    const wholeNamesMsg = namesMsg(data);
    const move = (held: Set<string>) => {
        const { moved, left } = moveKeys(values, context, held);
        const stay = entries.filter((e) => left.includes(e.key));
        return { moved, stay, rest: join(stay.map((e) => e.pair)) };
    };

    // a piece that doesn't name `msg` would run against the message
    const held = new Set(
        entries
            .filter(
                (e) =>
                    wholeNamesMsg &&
                    e.value instanceof Expression &&
                    !namesMsg(e.value.source),
            )
            .map((e) => e.key),
    );
    const result = move(held);
    const restChanges =
        wholeNamesMsg &&
        !namesMsg(result.rest) &&
        result.stay.some((e) => e.value instanceof Expression);
    if (!restChanges) return result;

    // so the pairs that name `msg` stay, to keep the rest as it ran
    entries.filter((e) => namesMsg(e.pair)).forEach((e) => held.add(e.key));
    return move(held);
}

function toResult(
    moved: FieldValue,
    context: ConvertContext,
    remainingData: () => string,
): ConvertResult {
    return Object.keys(moved).length
        ? {
              ok: true,
              fields: { ...context.fields, ...moved },
              data: remainingData(),
          }
        : { ok: false, reason: 'nothing' };
}

/**
 * Moves each key of Data that can move without changing the call into the
 * field of its name; the others stay in Data.
 */
export function convertData(
    data: string,
    context: ConvertContext,
): ConvertResult {
    if (context.jsonata) {
        const split = splitExpression(data, context.jsonata);
        if (!split.ok) return split;
        const { moved, rest } = movePairs(
            data,
            split.entries,
            split.join,
            context,
        );
        return toResult(moved, context, () => rest);
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(data);
    } catch {
        return { ok: false, reason: 'parse' };
    }
    if (!isPlainObject(parsed)) return { ok: false, reason: 'nothing' };
    const { moved, left } = moveKeys(parsed, context);
    return toResult(moved, context, () =>
        left.length
            ? JSON.stringify(
                  Object.fromEntries(left.map((key) => [key, parsed[key]])),
                  null,
                  2,
              )
            : '',
    );
}
