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
        },
    };
}
