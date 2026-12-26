import { initialValue } from '@ha-websocket/editor-components/field-kind';
import {
    type FieldSection,
    type FieldValue,
    fixedEntryFor,
} from '@ha-websocket/editor-components/field-schema';
import type { HassServices } from 'home-assistant-js-websocket';

import { type ActionTargets, parseActionName } from '../shared';
import { buildFieldSchema } from './field-schema';
import { takesTargets } from './targets';

/** What the node holds for its action. */
export interface ActionValues {
    targets: ActionTargets;
    fields: FieldValue;
}

/**
 * The field entries for a newly picked action: entries whose name exists on
 * it are kept as they are, the rest are dropped, and required fields with no
 * entry are filled with their default, or the first option of a dropdown.
 * Without a schema nothing is known about the action, so the entries stay as
 * stored.
 */
function entriesForPickedAction(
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

/**
 * The targets and fields to hold once a user picks `action`. The targets are
 * cleared when it takes none.
 */
export function pickAction(
    action: string,
    { targets, fields }: ActionValues,
    services: HassServices,
): ActionValues {
    const { domain, service } = parseActionName(action);
    return {
        targets: takesTargets(action, services) ? targets : {},
        fields: entriesForPickedAction(
            fields,
            buildFieldSchema(services[domain]?.[service]),
        ),
    };
}
