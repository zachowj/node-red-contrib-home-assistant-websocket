// The schema the field form is built from, and the pure rules over its value.

import type { DescriptionPlaceholders } from './description-placeholders.js';
import { fieldKind, startingValue } from './field-kind.js';
import {
    isPlainObject,
    selectorConfig,
    selectorKind,
    toList,
} from './selectors.js';

export {
    acceptsString,
    constantConfig,
    durationConfig,
    isMultiple,
    isPlainObject,
    MEDIA_KEYS,
    numberConfig,
    selectOptions,
    selectorKind,
    takesMediaKeys,
    toList,
} from './selectors.js';

/** Home Assistant's own selector shape, e.g. `{ number: { min: 0 } }`. */
export type FieldSelector = Record<string, unknown>;

/** Home Assistant's `filter` of a field, as the editor receives it. */
export interface FieldFilter {
    /** Any listed flag set on the entity passes. */
    supported_features?: (number | number[])[];
    /** Every key needs one of its values among the entity's attribute. */
    attribute?: Record<string, unknown[]>;
}

export interface FieldDef {
    name: string;
    label: string;
    description?: string;
    required?: boolean;
    default?: unknown;
    suffix?: string;
    selector?: FieldSelector;
    filter?: FieldFilter;
    /** A media field whose action takes a content ID without a type. */
    mediaTypeOptional?: boolean;
}

export interface FieldSection {
    /** The section's key in Home Assistant, to look its translation up. */
    key?: string;
    label: string;
    description?: string;
    /** Fills the `{name}` tokens of the descriptions in this section. */
    placeholders?: DescriptionPlaceholders;
    collapsed?: boolean;
    fields: FieldDef[];
}

/** The entry type of a fixed value. */
export const FIXED_VALUE = 'value';

/** The entry type of a JSONata expression. */
export const JSONATA = 'jsonata';

/** A fixed value (`value`) or the name of a dynamic source. */
export type FieldSource =
    typeof FIXED_VALUE | 'msg' | 'flow' | 'global' | 'env' | typeof JSONATA;

export interface FieldEntry {
    type: string;
    value: unknown;
}

/** Included fields only; an entry existing means the field is included. */
export type FieldValue = Record<string, FieldEntry>;

export const DYNAMIC_SOURCES: readonly FieldSource[] = [
    'msg',
    'flow',
    'global',
    'env',
    JSONATA,
];

/** Whether the field gets an include checkbox. */
export function hasIncludeCheckbox(field: FieldDef): boolean {
    if (field.required || !field.selector) return false;
    return !(
        selectorKind(field.selector) === 'boolean' && field.default === true
    );
}

/**
 * Whether the media widget's two boxes can hold `value`. A list or a string,
 * as an imported action may have, can only be shown.
 */
export function mediaIsEditable(value: unknown): boolean {
    return (
        value === undefined ||
        value === null ||
        value === '' ||
        isPlainObject(value)
    );
}

/**
 * Whether the list of media values can hold `value`: one value the media widget
 * can, or a list of objects.
 */
export function mediaListIsEditable(value: unknown): boolean {
    return Array.isArray(value)
        ? value.every(isPlainObject)
        : mediaIsEditable(value);
}

/** The entry a ticked field starts with. */
export function startingEntry(field: FieldDef): FieldEntry {
    return fieldKind(field.selector)
        ? { type: FIXED_VALUE, value: startingValue(field) }
        : { type: JSONATA, value: '' };
}

/**
 * The entry that holds a known `value` for a field: a fixed value where the
 * field has a kind, otherwise a JSONata expression that yields it.
 */
export function fixedEntryFor(field: FieldDef, value: unknown): FieldEntry {
    return fieldKind(field.selector)
        ? { type: FIXED_VALUE, value }
        : { type: JSONATA, value: JSON.stringify(value) };
}

/** `entries` with `name` set; the others stay as they are. */
export function withEntry(
    entries: FieldValue,
    name: string,
    entry: FieldEntry,
): FieldValue {
    return { ...entries, [name]: entry };
}

/** `entries` without `name`. */
export function withoutEntry(entries: FieldValue, name: string): FieldValue {
    const { [name]: _removed, ...rest } = entries;
    return rest;
}

/** Whether a collapsed section opens by itself. */
export function sectionIsOpen(
    section: FieldSection,
    entries: FieldValue,
): boolean {
    if (section.collapsed !== true) return true;
    return section.fields.some((field) => field.name in entries);
}

function stringList(value: unknown): string[] {
    return toList(value).map(String);
}

/** The `filter` entries of an entity selector, one or several. */
function filterEntries(
    config: Record<string, unknown>,
): Record<string, unknown>[] {
    return toList(config.filter).filter(
        (e): e is Record<string, unknown> => !!e && typeof e === 'object',
    );
}

/**
 * The domains an entity selector narrows to, space separated. A `filter`
 * entry (or list of entries) wins over the legacy top-level `domain`. Entries
 * are alternatives, so one without a domain leaves the picker unnarrowed.
 */
function entityDomains(config: Record<string, unknown>): string {
    const entries = filterEntries(config);
    if (entries.length === 0) return stringList(config.domain).join(' ');
    const lists = entries.map((e) => stringList(e.domain));
    if (lists.some((l) => l.length === 0)) return '';
    return [...new Set(lists.flat())].join(' ');
}

/** One `filter` entry of an entity selector: every listed key must match. */
export interface EntityFilter {
    domain: string[];
    integration: string[];
    device_class: string[];
    supported_features: (number | number[])[];
}

function entityFilterOf(source: Record<string, unknown>): EntityFilter {
    const features = source.supported_features;
    return {
        domain: stringList(source.domain),
        integration: stringList(source.integration),
        device_class: stringList(source.device_class),
        supported_features: toList(features).filter(
            (f): f is number | number[] =>
                typeof f === 'number' || Array.isArray(f),
        ),
    };
}

/**
 * The filter entries that narrow beyond the domain (see `entityDomains`). A
 * `filter` wins over the legacy top-level keys. Empty when nothing is
 * narrowed by integration, device class or features.
 */
function entityFilters(config: Record<string, unknown>): EntityFilter[] {
    const entries = filterEntries(config);
    const list = (entries.length ? entries : [config]).map(entityFilterOf);
    const narrows = list.some(
        (f) =>
            f.integration.length ||
            f.device_class.length ||
            f.supported_features.length,
    );
    return narrows ? list : [];
}

/** What an entity is, to match against the filters of a selector. */
export interface EntityFacts {
    entityId: string;
    attributes?: Record<string, unknown>;
    /** The entity registry's `platform`: the integration it comes from. */
    platform?: string;
}

/** Whether an entity passes the filters: any entry matching is enough. */
export function entityMatchesFilters(
    filters: readonly EntityFilter[],
    { entityId, attributes = {}, platform }: EntityFacts,
): boolean {
    if (filters.length === 0) return true;
    const domain = entityId.split('.')[0];
    return filters.some(
        (f) =>
            (!f.domain.length || f.domain.includes(domain)) &&
            // an unknown platform (registry not loaded, or no registry entry)
            // must not empty the picker, so it is not held against the entity
            (!f.integration.length ||
                platform === undefined ||
                f.integration.includes(platform)) &&
            (!f.device_class.length ||
                f.device_class.includes(String(attributes.device_class))) &&
            (!f.supported_features.length ||
                entityPasses(
                    { supported_features: f.supported_features },
                    attributes,
                )),
    );
}

export function entityConfig(selector?: FieldSelector) {
    const config = selectorConfig(selector);
    return {
        multiple: config.multiple === true,
        domain: entityDomains(config),
        filters: entityFilters(config),
        include: stringList(config.include_entities),
        exclude: stringList(config.exclude_entities),
    };
}

/** Limit entity ids to `include` (when given) and drop `exclude`. */
export function filterEntityIds(
    ids: string[],
    { include, exclude }: { include?: string[]; exclude?: string[] },
): string[] {
    return ids.filter(
        (id) =>
            (!include?.length || include.includes(id)) &&
            !exclude?.includes(id),
    );
}

/** The unit and range a number box shows. */
export function rangeText({
    min,
    max,
}: {
    min?: number;
    max?: number;
}): string {
    if (min !== undefined && max !== undefined) return `${min} – ${max}`;
    if (min !== undefined) return `≥ ${min}`;
    if (max !== undefined) return `≤ ${max}`;
    return '';
}

/** The input `type`, `prefix` and `suffix` of a text selector. */
export function textConfig(selector?: FieldSelector) {
    const config = selectorConfig(selector);
    const text = (value: unknown) =>
        typeof value === 'string' ? value : undefined;
    return {
        type: text(config.type) ?? 'text',
        prefix: text(config.prefix),
        suffix: text(config.suffix),
    };
}

/** The suggestion config of a field: its selector kind's own config. */
export function suggestConfig(selector?: FieldSelector) {
    return { kind: selectorKind(selector), config: selectorConfig(selector) };
}

type EntityStates = Record<
    string,
    { attributes?: Record<string, unknown> } | undefined
>;

function entityPasses(
    filter: FieldFilter,
    attributes: Record<string, unknown>,
): boolean {
    const features = filter.supported_features;
    if (features?.length) {
        const bitmask = Number(attributes.supported_features ?? 0);
        const any = features.some((feature) =>
            [feature].flat().every((bit) => (bitmask & bit) !== 0),
        );
        if (!any) return false;
    }
    const wanted = filter.attribute;
    if (wanted) {
        return Object.entries(wanted).every(([key, allowed]) => {
            const have = attributes[key];
            if (have === undefined || !Array.isArray(allowed)) return false;
            return Array.isArray(have)
                ? have.some((v) => allowed.includes(v))
                : allowed.includes(have);
        });
    }
    return true;
}

/**
 * Whether the targeted entities support a field, as in Home Assistant: any one
 * of them passing the field's filter is enough, and an entity with no state
 * doesn't pass. A field without a filter is always supported.
 */
export function fieldSupported(
    field: FieldDef,
    entityIds: readonly string[],
    entities: EntityStates,
): boolean {
    const { filter } = field;
    if (!filter || (!filter.supported_features?.length && !filter.attribute)) {
        return true;
    }
    return entityIds.some((id) => {
        const entity = entities[id];
        return entity ? entityPasses(filter, entity.attributes ?? {}) : false;
    });
}
