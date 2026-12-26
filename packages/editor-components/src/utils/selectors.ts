// Readers of Home Assistant's selectors, and of the values they describe.

import type { FieldSelector } from './field-schema.js';

/** The selector's name: the single key of its object. */
export function selectorKind(selector?: FieldSelector): string | undefined {
    if (!selector || typeof selector !== 'object') return undefined;
    return Object.keys(selector)[0];
}

/** Whether a field's fixed value may be a plain string besides JSON. */
export function acceptsString(selector?: FieldSelector): boolean {
    return selectorKind(selector) === 'object';
}

/** The selector's own config, `{}` when it has none. */
export function selectorConfig(
    selector?: FieldSelector,
): Record<string, unknown> {
    const kind = selectorKind(selector);
    const config = kind ? selector?.[kind] : undefined;
    return config && typeof config === 'object'
        ? (config as Record<string, unknown>)
        : {};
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

export function durationConfig(selector?: FieldSelector) {
    const config = selectorConfig(selector);
    return {
        enableDay: config.enable_day === true,
        enableMillisecond: config.enable_millisecond === true,
        allowNegative: config.allow_negative === true,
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

/** A value Home Assistant allows as one or a list, as a list. */
export function toList(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    return value === undefined || value === null || value === '' ? [] : [value];
}

/** Whether `value` holds nothing to send. */
export function isEmpty(value: unknown): boolean {
    return (
        value === undefined ||
        value === null ||
        value === '' ||
        (Array.isArray(value) && value.length === 0)
    );
}
