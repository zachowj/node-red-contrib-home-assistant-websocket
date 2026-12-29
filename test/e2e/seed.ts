/* eslint-disable camelcase -- Home Assistant's wire format */
import type {
    HassArea,
    HassFloor,
    HassLabel,
    SlimHassDevice,
    SlimHassEntity,
    SlimHassEntityRegistryEntry,
} from '../../src/types/home-assistant';

/**
 * Registry data for the seeded pass, keyed by comms topic type, in the shapes
 * `config-server/Comms.ts` publishes. Fixtures should store these ids.
 */
export function seedData() {
    const entity = (
        entity_id: string,
        state: string,
        friendly_name: string,
    ): SlimHassEntity => ({
        entity_id,
        state,
        attributes: { friendly_name },
    });

    const entities: Record<string, SlimHassEntity> = {
        'sensor.kitchen_temperature': entity(
            'sensor.kitchen_temperature',
            '21.5',
            'Kitchen temperature',
        ),
        'binary_sensor.front_door': entity(
            'binary_sensor.front_door',
            'off',
            'Front door',
        ),
        'calendar.family': entity('calendar.family', 'off', 'Family'),
        'person.alex': entity('person.alex', 'home', 'Alex'),
        'device_tracker.phone': entity('device_tracker.phone', 'home', 'Phone'),
        'zone.home': entity('zone.home', '1', 'Home'),
        'zone.work': entity('zone.work', '0', 'Work'),
    };

    const areas: Partial<HassArea>[] = [
        { area_id: 'kitchen', name: 'Kitchen', floor_id: 'ground' },
    ];
    const floors: Partial<HassFloor>[] = [
        { floor_id: 'ground', name: 'Ground floor' },
    ];
    const labels: Partial<HassLabel>[] = [
        { label_id: 'climate', name: 'Climate' },
    ];
    const devices: Partial<SlimHassDevice>[] = [
        {
            id: 'device-thermometer',
            area_id: 'kitchen',
            labels: ['climate'],
            name: 'Thermometer',
        },
    ];
    const entityRegistry: Partial<SlimHassEntityRegistryEntry>[] = Object.keys(
        entities,
    ).map((entity_id) => ({
        entity_id,
        id: `registry-${entity_id}`,
        area_id: 'kitchen',
        device_id: 'device-thermometer',
        labels: [],
        platform: 'e2e',
    }));

    return {
        areas,
        devices,
        entities,
        entityRegistry,
        floors,
        labels,
        services: {
            light: { turn_on: { name: 'Turn on', fields: {} } },
            ai_task: {
                generate_data: {
                    name: 'Generate data',
                    fields: {
                        attachments: {
                            name: 'Attachments',
                            selector: { media: { multiple: true } },
                        },
                        image: {
                            name: 'Image',
                            selector: { media: { multiple: true } },
                        },
                    },
                },
            },
            e2e: {
                fields: {
                    name: 'Selector fields',
                    description: 'Covers the selectors of the action form.',
                    fields: {
                        entity: {
                            name: 'Entity',
                            selector: {
                                entity: {
                                    filter: [{ domain: 'sensor' }],
                                    exclude_entities: [
                                        'sensor.kitchen_temperature',
                                    ],
                                },
                            },
                        },
                        names: {
                            name: 'Names',
                            selector: { text: { multiple: true } },
                        },
                        secret: {
                            name: 'Secret',
                            selector: {
                                text: { type: 'password', suffix: 'sec' },
                            },
                        },
                        mode: {
                            name: 'Mode',
                            selector: {
                                select: {
                                    options: ['b', 'a'],
                                    custom_value: true,
                                    sort: true,
                                },
                            },
                        },
                        toggle: {
                            name: 'Toggle',
                            selector: {
                                button_toggle: { options: ['on', 'off'] },
                            },
                        },
                        payload: {
                            name: 'Payload',
                            selector: { object: {} },
                        },
                        wait: {
                            name: 'Wait',
                            selector: {
                                duration: {
                                    enable_millisecond: true,
                                    allow_negative: true,
                                },
                            },
                        },
                        flag: {
                            name: 'Flag',
                            selector: { boolean: {} },
                        },
                        unknown: {
                            name: 'Unknown',
                            selector: { made_up: {} },
                        },
                    },
                },
            },
        },
    };
}

/**
 * What the device node's admin routes answer for the seeded thermometer, keyed
 * by route. `pnpm tray-shot --seeded` serves these; specs mock their own.
 */
export function seedDeviceRoutes() {
    const trigger = (domain: string, type: string) => ({
        device_id: 'device-thermometer',
        domain,
        platform: 'device',
        type,
    });
    const action = (domain: string, type: string) => ({
        device_id: 'device-thermometer',
        domain,
        entity_id: `${domain}.kitchen`,
        type,
    });

    return {
        deviceTriggers: [
            trigger('sensor', 'temperature'),
            trigger('zha', 'remote_press'),
            trigger('light', 'turned_on'),
        ],
        deviceTriggerCapabilities: [
            { name: 'above', type: 'float', description: { suffix: '°C' } },
            { name: 'for', type: 'positive_time_period_dict' },
        ],
        deviceActions: [action('light', 'turn_on'), action('light', 'toggle')],
        deviceActionCapabilities: [
            { name: 'brightness_pct', type: 'integer', valueMax: 100 },
            { name: 'flag', type: 'boolean' },
            {
                name: 'flash',
                type: 'select',
                options: [
                    ['short', 'short'],
                    ['long', 'long'],
                ],
            },
            { name: 'note', type: 'string' },
        ],
    };
}
