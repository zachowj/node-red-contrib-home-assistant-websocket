import { describe, expect, it } from 'vitest';

import { buildDocsSeed } from '../../../scripts/docs-screenshots/seed';

const action = (props: Record<string, unknown>) => ({
    id: 'a',
    type: 'api-call-service',
    ...props,
});

describe('buildDocsSeed', () => {
    it('adds an entity, with a readable name, for each entity id a flow uses', () => {
        const { entities } = buildDocsSeed([
            action({ entityId: ['light.front_porch', 'light.garage'] }),
            {
                id: 'b',
                type: 'server-state-changed',
                entities: { entity: ['sensor.kitchen_temperature'] },
            },
        ]);

        expect(Object.keys(entities).sort()).toEqual([
            'light.front_porch',
            'light.garage',
            'sensor.kitchen_temperature',
        ]);
        expect(entities['light.front_porch']).toMatchObject({
            entity_id: 'light.front_porch',
            attributes: { friendly_name: 'Front porch' },
        });
    });

    it('registers each entity so pickers can list it', () => {
        const { entityRegistry } = buildDocsSeed([
            action({ entityId: ['light.garage'] }),
        ]);

        expect(entityRegistry).toEqual([
            expect.objectContaining({ entity_id: 'light.garage' }),
        ]);
    });

    it('adds the services that actions call, grouped by domain', () => {
        const { services } = buildDocsSeed([
            action({ action: 'light.turn_on' }),
            action({ action: 'light.turn_off' }),
            action({ action: 'notify.mobile_app_phone' }),
        ]);

        expect(Object.keys(services.light)).toEqual(['turn_on', 'turn_off']);
        expect(Object.keys(services.notify)).toEqual(['mobile_app_phone']);
    });

    it('ignores templated actions and unrelated strings', () => {
        const { entities, services } = buildDocsSeed([
            action({ action: 'homeassistant.turn_{{payload}}' }),
            { id: 'c', type: 'inject', payload: 'sensor.not_listed' },
        ]);

        expect(entities).toEqual({});
        expect(services).toEqual({});
    });

    it('adds areas, floors, labels and devices by id', () => {
        const seed = buildDocsSeed([
            action({
                areaId: ['laundry_room'],
                floorId: ['ground_floor'],
                labelId: ['lights'],
                deviceId: ['abc123'],
            }),
        ]);

        expect(seed.areas).toEqual([
            expect.objectContaining({
                area_id: 'laundry_room',
                name: 'Laundry room',
            }),
        ]);
        expect(seed.floors).toEqual([
            expect.objectContaining({ floor_id: 'ground_floor' }),
        ]);
        expect(seed.labels).toEqual([
            expect.objectContaining({ label_id: 'lights' }),
        ]);
        expect(seed.devices).toEqual([
            expect.objectContaining({ id: 'abc123' }),
        ]);
    });

    it('names ids that the examples use as Home Assistant generated them', () => {
        const { areas } = buildDocsSeed(
            [action({ areaId: ['75a88dfa58844f8aad752dde5bc51fc7'] })],
            { '75a88dfa58844f8aad752dde5bc51fc7': 'Laundry Room' },
        );

        expect(areas[0].name).toBe('Laundry Room');
    });

    it('accepts a single node object as well as a list', () => {
        const { entities } = buildDocsSeed(
            action({ entityId: ['light.garage'] }) as never,
        );

        expect(Object.keys(entities)).toEqual(['light.garage']);
    });
});
