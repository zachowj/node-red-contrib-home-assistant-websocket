// The schema the field form is built from, and the pure rules over its value.

import type { DescriptionPlaceholders } from './description-placeholders.js';
import { DEFAULT_DURATION_UNIT } from './field-values.js';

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

/** The widgets this form has a fixed-value control for. */
export type WidgetKind =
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

/** Selectors whose value is a string id, offered as a box with suggestions. */
const SUGGEST_SELECTORS = new Set([
    'state',
    'config_entry',
    'theme',
    'language',
    'icon',
    'addon',
    'backup_location',
    'conversation_agent',
    'assist_pipeline',
    'statistic',
    'country',
    'attribute',
]);

/** The selector's name: the single key of its object. */
export function selectorKind(selector?: FieldSelector): string | undefined {
    if (!selector || typeof selector !== 'object') return undefined;
    return Object.keys(selector)[0];
}

/** Whether a field's fixed value may be a plain string besides JSON. */
export function acceptsString(selector?: FieldSelector): boolean {
    return selectorKind(selector) === 'object';
}

function selectorConfig(selector?: FieldSelector): Record<string, unknown> {
    const kind = selectorKind(selector);
    const config = kind ? selector?.[kind] : undefined;
    return config && typeof config === 'object'
        ? (config as Record<string, unknown>)
        : {};
}

/**
 * The widget for a field's fixed value, or `undefined` when it has none and
 * starts on JSONata (unknown, missing and not yet supported selectors).
 */
export function widgetFor(selector?: FieldSelector): WidgetKind | undefined {
    const kind = selectorKind(selector);
    const config = selectorConfig(selector);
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
            return kind && SUGGEST_SELECTORS.has(kind) ? 'suggest' : undefined;
    }
}

/** Whether the field gets an include checkbox. */
export function hasIncludeCheckbox(field: FieldDef): boolean {
    if (field.required || !field.selector) return false;
    return !(
        selectorKind(field.selector) === 'boolean' && field.default === true
    );
}

/**
 * The field's `default`, unless a dropdown doesn't offer it: some integrations
 * ship one their action refuses.
 */
function usableDefault(field: FieldDef): unknown {
    if (widgetFor(field.selector) !== 'select') return field.default;
    const options = selectOptions(field.selector);
    return !options.length ||
        options.some((o) => o.value === String(field.default))
        ? field.default
        : undefined;
}

/** The fixed value a field starts with when ticked, or picked on a new action. */
export function startingValue(field: FieldDef): unknown {
    const preset = usableDefault(field);
    if (preset !== undefined) return preset;
    const config = selectorConfig(field.selector);
    switch (widgetFor(field.selector)) {
        case 'boolean':
            return false;
        case 'number':
            return typeof config.min === 'number' ? config.min : 0;
        case 'duration':
            return { [DEFAULT_DURATION_UNIT]: 0 };
        case 'color':
            return [255, 255, 255];
        case 'color_temp': {
            const mired = config.unit === 'mired';
            const min = mired ? (config.min ?? config.min_mireds) : config.min;
            return typeof min === 'number' ? min : mired ? 153 : 2000;
        }
        case 'constant':
            return config.value;
        case 'media':
            return isMultiple(field.selector) ? [] : {};
        case 'structured':
            return {};
        case 'checkboxes':
        case 'text_list':
            return [];
        case 'select':
            return selectOptions(field.selector)[0]?.value ?? '';
        case 'entity':
        case 'area':
        case 'device':
        case 'floor':
        case 'label':
            return config.multiple ? [] : '';
        default:
            return '';
    }
}

/**
 * What a new field is filled with before the user touches it: its `default`,
 * else the first option of a dropdown. `undefined` when it starts empty.
 */
export function initialValue(field: FieldDef): unknown {
    const preset = usableDefault(field);
    if (preset !== undefined) return preset;
    if (widgetFor(field.selector) !== 'select') return undefined;
    return selectOptions(field.selector)[0]?.value;
}

/** Whether `value` is an object with keys: not `null` and not a list. */
export function isPlainObject(
    value: unknown,
): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The keys Home Assistant splits a `media` object into. */
export const MEDIA_KEYS: readonly string[] = [
    'media_content_id',
    'media_content_type',
];

/**
 * Whether `field` is the `media` field that takes what Home Assistant also
 * takes as the `MEDIA_KEYS`.
 */
export function takesMediaKeys(field: {
    name: string;
    selector?: FieldSelector;
}): boolean {
    return field.name === 'media' && selectorKind(field.selector) === 'media';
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
    return widgetFor(field.selector)
        ? { type: FIXED_VALUE, value: startingValue(field) }
        : { type: JSONATA, value: '' };
}

/**
 * The entry that holds a known `value` for a field: a fixed value where the
 * field has a widget, otherwise a JSONata expression that yields it.
 */
export function fixedEntryFor(field: FieldDef, value: unknown): FieldEntry {
    return widgetFor(field.selector)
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

/** The `{ label, value }` items of a select selector's options. */
export function selectOptions(
    selector?: FieldSelector,
): { value: string; label: string; raw: unknown }[] {
    const options = selectorConfig(selector).options;
    if (!Array.isArray(options)) return [];
    const items = options.map((option) =>
        typeof option === 'object' && option !== null
            ? {
                  raw: (option as { value: unknown }).value,
                  value: String((option as { value: unknown }).value),
                  label: String(
                      (option as { label?: unknown }).label ??
                          (option as { value: unknown }).value,
                  ),
              }
            : { raw: option, value: String(option), label: String(option) },
    );
    if (selectorConfig(selector).sort === true) {
        items.sort((a, b) => a.label.localeCompare(b.label));
    }
    return items;
}

export function numberConfig(selector?: FieldSelector) {
    const config = selectorConfig(selector);
    return {
        min: config.min as number | undefined,
        max: config.max as number | undefined,
        step: config.step as number | 'any' | undefined,
        unit: config.unit_of_measurement as string | undefined,
    };
}

/** A value Home Assistant allows as one or a list, as a list. */
export function toList(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    return value === undefined || value === null || value === '' ? [] : [value];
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

export function durationConfig(selector?: FieldSelector) {
    const config = selectorConfig(selector);
    return {
        enableDay: config.enable_day === true,
        enableMillisecond: config.enable_millisecond === true,
        allowNegative: config.allow_negative === true,
    };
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

export function constantConfig(selector?: FieldSelector) {
    const config = selectorConfig(selector);
    return { value: config.value, label: config.label as string | undefined };
}

/** The `multiple` flag of an area, device, floor, label, entity or media selector. */
export function isMultiple(selector?: FieldSelector): boolean {
    return selectorConfig(selector).multiple === true;
}

/** The entity ids a `state` selector names itself, as a list. */
function listOf(value: unknown): string[] {
    if (typeof value === 'string') return [value];
    return Array.isArray(value)
        ? value.filter((v): v is string => typeof v === 'string')
        : [];
}

/** Domains whose state is one choice among those in their `options`. */
const OPTION_ATTRIBUTE_DOMAINS: Record<string, string> = {
    input_select: 'options',
    select: 'options',
};

/**
 * Suggestions for a string-id field. A `state` selector offers the states (or
 * the values of its `attribute`) of the entities it names, else of `entityIds`;
 * the other selectors have none.
 */
export function stateSuggestions(
    config: Record<string, unknown>,
    entityIds: readonly string[],
    entities: Record<
        string,
        { state: string; attributes?: Record<string, unknown> } | undefined
    >,
): string[] {
    const own = listOf(config.entity_id);
    const ids = own.length ? own : entityIds;
    const configured =
        typeof config.attribute === 'string' ? config.attribute : undefined;
    const out = new Set<string>();
    for (const id of ids) {
        const entity = entities[id];
        if (!entity) continue;
        // as Home Assistant does: these hold their choices in an attribute
        const attribute =
            configured ?? OPTION_ATTRIBUTE_DOMAINS[id.split('.')[0]];
        if (!attribute) {
            out.add(entity.state);
            continue;
        }
        const attrs = entity.attributes ?? {};
        for (const key of [attribute, `${attribute}_list`, `${attribute}s`]) {
            const value = attrs[key];
            if (Array.isArray(value)) {
                value.forEach((v) => typeof v === 'string' && out.add(v));
                break;
            }
            if (typeof value === 'string' && key === attribute) {
                out.add(value);
            }
        }
    }
    return [...out];
}

/**
 * The attribute names of the entities a field targets: the selector's own
 * `entity_id`, else `entityIds`. Falls back to the sent attribute keys for
 * entity data without `attribute_names`.
 */
export function attributeNameSuggestions(
    config: Record<string, unknown>,
    entityIds: readonly string[],
    entities: Record<
        string,
        | {
              attribute_names?: string[];
              attributes?: Record<string, unknown>;
          }
        | undefined
    >,
): string[] {
    const own = listOf(config.entity_id);
    const names = new Set<string>();
    for (const id of own.length ? own : entityIds) {
        const entity = entities[id];
        for (const name of entity?.attribute_names ??
            Object.keys(entity?.attributes ?? {})) {
            names.add(name);
        }
    }
    return [...names];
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
