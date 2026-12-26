import { initialValue } from '@ha-websocket/editor-components/field-kind';
import {
    type FieldSection,
    type FieldValue,
    fixedEntryFor,
} from '@ha-websocket/editor-components/field-schema';

/**
 * The field entries for a newly picked action: entries whose name exists on
 * it are kept as they are, the rest are dropped, and required fields with no
 * entry are filled with their default, or the first option of a dropdown. Without a schema nothing is known about the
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
        } else if (field.required) {
            const value = initialValue(field);
            if (value !== undefined) {
                next[field.name] = fixedEntryFor(field, value);
            }
        }
    }
    return next;
}
