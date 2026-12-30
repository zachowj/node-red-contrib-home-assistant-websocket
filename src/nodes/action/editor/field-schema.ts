import type {
    FieldDef,
    FieldSection,
} from '@ha-websocket/editor-components/field-schema';
import type { HaDataMap } from '@ha-websocket/editor-components/ha-data-source';

import { ACTION_QUIRKS } from '../quirks';
import { findService, parseActionName, type ServiceField } from '../shared';

export interface ServiceDefinition {
    /** Each a `ServiceField`, from Home Assistant: check before use. */
    fields?: Record<string, unknown>;
    /** Fills the `{name}` tokens of the descriptions. */
    description_placeholders?: Record<string, unknown>;
}

/** `entity_id` -> `Entity ID`: the label when Home Assistant sends no name. */
export const humanize = (key: string): string =>
    key
        .split('_')
        .filter(Boolean)
        .map((word, i) =>
            word === 'id'
                ? 'ID'
                : i === 0
                  ? word.charAt(0).toUpperCase() + word.slice(1)
                  : word,
        )
        .join(' ') || key;

const toField = (key: string, field: ServiceField): FieldDef => ({
    name: key,
    label: field.name || humanize(key),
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
    const entries = Object.entries(service?.fields ?? {}) as [
        string,
        ServiceField | undefined,
    ][];
    const sections: FieldSection[] = [];
    let loose: FieldSection | undefined;
    const placeholders =
        service?.description_placeholders &&
        typeof service.description_placeholders === 'object'
            ? { placeholders: service.description_placeholders }
            : {};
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
                ...(field.description && { description: field.description }),
                ...placeholders,
                ...(field.collapsed !== undefined && {
                    collapsed: field.collapsed,
                }),
                fields,
            });
            continue;
        }
        if (!loose) {
            loose = { label: '', ...placeholders, fields: [] };
            sections.push(loose);
        }
        loose.fields.push(toField(key, field));
    }
    return sections.length ? sections : undefined;
}

/** `field` as a multiple entity selector that still shows one stored ID. */
const asEntityList = (field: FieldDef): FieldDef => {
    const selector = field.selector as { entity?: object | null } | undefined;
    if (!selector || !('entity' in selector)) return field;
    return {
        ...field,
        selector: { entity: { ...selector.entity, multiple: true } },
        stringOrList: true,
    };
};

/** `schema` with what is particular to `action` (`domain.service`) marked. */
export function withQuirks(
    schema: FieldSection[],
    action: string,
): FieldSection[] {
    const quirk = ACTION_QUIRKS[action];
    if (!quirk?.mediaTypeOptional && !quirk?.entityList) return schema;
    return schema.map((section) => ({
        ...section,
        fields: section.fields.map((field) => {
            if (quirk.entityList?.includes(field.name)) {
                return asEntityList(field);
            }
            return quirk.mediaTypeOptional?.includes(field.name)
                ? { ...field, mediaTypeOptional: true }
                : field;
        }),
    }));
}

/** The fields of `action`, quirks included: empty when it has none to show. */
export function actionFieldSchema(
    action: string,
    services: HaDataMap['services'],
): FieldSection[] {
    const { domain, service } = parseActionName(action);
    return withQuirks(
        buildFieldSchema(findService(action, services)) ?? [],
        `${domain}.${service}`.toLowerCase(),
    );
}
