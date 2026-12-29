import type { DeviceEvent, DeviceKind } from '../data/ha-data-source.js';

export interface DeviceEventLabelOptions {
    /** The name of the entity the event acts on, for `{entity_name}`. */
    entityName: () => string;
    /** A placeholder that couldn't be filled stays in the label. */
    onError: (error: unknown) => void;
}

/**
 * What the event list calls a device trigger or action: Home Assistant's
 * translation of it, else its raw type and subtype.
 */
export function deviceEventLabel(
    kind: DeviceKind,
    event: DeviceEvent,
    translations: Record<string, string>,
    { entityName, onError }: DeviceEventLabelOptions,
): string {
    const key = (part: 'type' | 'subtype') =>
        `component.${event.domain}.device_automation.${kind}_${part}.${event[part]}`;

    let label =
        translations[key('type')] ??
        (event.subtype ? `"${event.subtype}" ${event.type}` : event.type);

    const placeholders = {
        entity_name: entityName,
        subtype: (): string =>
            translations[key('subtype')] || (event.subtype as string),
    };
    for (const [name, value] of Object.entries(placeholders)) {
        if (!label.includes(`{${name}}`)) continue;
        try {
            label = label.replace(`{${name}}`, value());
        } catch (error) {
            onError(error);
        }
    }

    return label;
}
