import { HassServices } from 'home-assistant-js-websocket';

import { DeepReadonly } from '../../types/home-assistant';

/** Attributes the editor always reads, whatever the services say. */
export const ALWAYS_SENT_ATTRIBUTES = [
    // the choices of an input_select or select; the editor reads them for a
    // state field (OPTION_ATTRIBUTE_DOMAINS in editor-components field-schema.ts)
    'options',
    'supported_color_modes',
    'supported_features',
];
/** An allowlisted array longer than this is not sent. */
export const MAX_ARRAY_LENGTH = 200;

/**
 * The attribute names a state selector may read for one attribute: the
 * attribute itself and its `_list` and plural (`s`) forms, e.g. `hvac_mode`
 * reads `hvac_modes`.
 */
export const attributeNameForms = (attribute: string): string[] => [
    attribute,
    `${attribute}_list`,
    `${attribute}s`,
];

export const setsEqual = <T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean =>
    a.size === b.size && [...a].every((item) => b.has(item));

const collectAttributeNames = (
    fields: Record<string, any> | undefined,
    names: Set<string>,
): void => {
    for (const field of Object.values(fields ?? {})) {
        if (!field || typeof field !== 'object') continue;
        // a collapsible section holds its own fields
        collectAttributeNames(field.fields, names);
        for (const key of Object.keys(field.filter?.attribute ?? {})) {
            names.add(key);
        }
        const attribute = field.selector?.state?.attribute;
        if (typeof attribute === 'string' && attribute) {
            attributeNameForms(attribute).forEach((name) => names.add(name));
        }
    }
};

/** The attribute names the editor reads, derived from the services. */
export const deriveAllowlist = (
    services: DeepReadonly<HassServices> | undefined,
): Set<string> => {
    const names = new Set<string>(ALWAYS_SENT_ATTRIBUTES);
    for (const domain of Object.values(services ?? {})) {
        for (const service of Object.values(domain ?? {})) {
            collectAttributeNames((service as any)?.fields, names);
        }
    }
    return names;
};
