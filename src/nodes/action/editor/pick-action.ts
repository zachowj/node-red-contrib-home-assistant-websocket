import {
    type FieldSection,
    type FieldValue,
    widgetFor,
} from '@ha-websocket/editor-components/field-schema';

/**
 * The field entries for a newly picked action: entries whose name exists on
 * it are kept as they are, the rest are dropped, and required fields with a
 * default and no entry are filled. Without a schema nothing is known about the
 * action, so the entries stay as stored.
 */
export function entriesForPickedAction(
    entries: FieldValue,
    schema: FieldSection[] | undefined,
): FieldValue {
    if (!schema?.length) return entries;
    const next: FieldValue = {};
    for (const field of schema.flatMap((section) => section.fields)) {
        const kept = Object.prototype.hasOwnProperty.call(entries, field.name)
            ? entries[field.name]
            : undefined;
        if (kept) {
            next[field.name] = kept;
        } else if (field.required && field.default !== undefined) {
            next[field.name] = widgetFor(field.selector)
                ? { type: 'value', value: field.default }
                : { type: 'jsonata', value: JSON.stringify(field.default) };
        }
    }
    return next;
}
