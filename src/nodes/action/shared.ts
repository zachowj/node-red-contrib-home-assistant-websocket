import type { FieldFilter } from '@ha-websocket/editor-components/field-schema';

/*
 * Types and names the action controller (server) and the action editor share.
 * Plain TypeScript with no runtime imports, so both tsconfigs can compile it.
 */

/** The stored entry type of a fixed value; any other type is a dynamic source. */
export const FIXED_VALUE = 'value';

/** The stored entry type of a JSONata expression. */
export const JSONATA = 'jsonata';

/** One field of Home Assistant's `get_services` output. */
export interface ServiceField {
    name?: string;
    description?: string;
    required?: boolean;
    default?: unknown;
    selector?: Record<string, unknown> | null;
    filter?: FieldFilter;
    // a section holds more fields
    fields?: Record<string, ServiceField>;
    collapsed?: boolean;
}

/** An action as Home Assistant names it: `domain.service`. */
export interface ActionName {
    domain: string;
    service: string;
}

/** The names of the required fields of a service, nested sections included. */
export function requiredFieldNames(
    fields: Record<string, ServiceField>,
): string[] {
    return Object.entries(fields).flatMap(([name, field]) =>
        field?.fields
            ? requiredFieldNames(field.fields)
            : field?.required
              ? [name]
              : [],
    );
}

/** The fixed targets of an action, by kind. */
export type FixedTargets = Partial<
    Record<'entity' | 'device' | 'area' | 'floor' | 'label', string[]>
>;
