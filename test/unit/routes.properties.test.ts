import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setRED } from '../../src/globals';
import { createRoutes } from '../../src/routes';

const states: Record<string, object> = {
    'light.kitchen': {
        entity_id: 'light.kitchen',
        attributes: { supported_color_modes: ['color_temp', 'hs'] },
    },
    'sensor.temp': {
        entity_id: 'sensor.temp',
        attributes: { unit_of_measurement: 'C' },
    },
};

const websocket = {
    getStates: () => states,
    getState: (id: string) => states[id],
};

describe('properties route', () => {
    const routes = new Map<string, (...args: any[]) => any>();

    const callRoute = (req: object) => {
        const res = { json: vi.fn() };
        routes.get('GET /homeassistant/properties/:serverId?')!(req, res);
        return res.json.mock.calls[0][0] as string[];
    };

    beforeEach(() => {
        routes.clear();
        setRED({
            auth: { needsPermission: vi.fn(() => () => undefined) },
            httpAdmin: {
                get: (path: string, ...handlers: ((...args: any[]) => any)[]) =>
                    routes.set(`GET ${path}`, handlers.at(-1)!),
                post: vi.fn(),
            },
            log: { error: vi.fn() },
        } as unknown as NodeAPI);
        createRoutes();
    });

    it('lists properties of all entities, including whole arrays', () => {
        const result = callRoute({ query: {}, homeAssistant: { websocket } });

        expect(result).toContain('attributes.supported_color_modes');
        expect(result).toContain('attributes.supported_color_modes.0');
        expect(result).toContain('attributes.unit_of_measurement');
    });

    it('limits properties to one entity when entityId is given', () => {
        const result = callRoute({
            query: { entityId: 'sensor.temp' },
            homeAssistant: { websocket },
        });

        expect(result).toEqual(['entity_id', 'attributes.unit_of_measurement']);
    });

    it('returns an empty list for an unknown entity', () => {
        const result = callRoute({
            query: { entityId: 'light.missing' },
            homeAssistant: { websocket },
        });

        expect(result).toEqual([]);
    });
});
