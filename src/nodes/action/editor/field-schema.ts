import type {
    FieldDef,
    FieldFilter,
    FieldSection,
} from '@ha-websocket/editor-components/field-schema';

/** One field of Home Assistant's `get_services` output. */
interface ServiceField {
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

export interface ServiceDefinition {
    fields?: Record<string, ServiceField>;
}

const toField = (key: string, field: ServiceField): FieldDef => ({
    name: key,
    label: field.name || key,
    ...(field.description && { description: field.description }),
    ...(field.required && { required: true }),
    ...(field.default !== undefined && { default: field.default }),
    ...(field.selector &&
        typeof field.selector === 'object' && { selector: field.selector }),
    ...(field.filter &&
        typeof field.filter === 'object' && {
            filter: field.filter,
        }),
});

/**
 * The form's schema for one action, built from whichever keys Home Assistant
 * sent: plain fields together, each section of its own. `undefined` when the
 * action has no fields to show.
 */
export function buildFieldSchema(
    service?: ServiceDefinition,
): FieldSection[] | undefined {
    const entries = Object.entries(service?.fields ?? {});
    const sections: FieldSection[] = [];
    let loose: FieldSection | undefined;
    for (const [key, field] of entries) {
        if (!field || typeof field !== 'object') continue;
        if (field.fields && typeof field.fields === 'object') {
            loose = undefined;
            const fields = Object.entries(field.fields)
                .filter(([, f]) => f && typeof f === 'object')
                .map(([k, f]) => toField(k, f));
            if (!fields.length) continue;
            sections.push({
                key,
                label: field.name || key,
                ...(field.collapsed !== undefined && {
                    collapsed: field.collapsed,
                }),
                fields,
            });
            continue;
        }
        if (!loose) {
            loose = { label: '', fields: [] };
            sections.push(loose);
        }
        loose.fields.push(toField(key, field));
    }
    return sections.length ? sections : undefined;
}
