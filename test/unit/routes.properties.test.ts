import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setRED } from '../../src/globals';
import { createRoutes, getPropertyPaths } from '../../src/routes';

const entity = {
    entity_id: 'light.kitchen',
    state: 'on',
    attributes: {
        supported_color_modes: ['color_temp', 'hs'],
        effect_list: [{ name: 'rainbow' }],
    },
};

describe('getPropertyPaths', () => {
    it('lists arrays both by index and as a whole', () => {
        const paths = getPropertyPaths(entity);

        expect(paths).toEqual(
            expect.arrayContaining([
                'entity_id',
                'state',
                'attributes.supported_color_modes',
                'attributes.supported_color_modes.0',
                'attributes.supported_color_modes.1',
                'attributes.effect_list',
                'attributes.effect_list.0.name',
            ]),
        );
        expect(new Set(paths).size).toBe(paths.length);
    });
});

describe('properties route', () => {
    const routes = new Map<string, (...args: any[]) => any>();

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

    it('includes array properties without an index', () => {
        const res = { json: vi.fn() };
        routes.get('GET /homeassistant/properties/:serverId?')!(
            {
                query: {},
                homeAssistant: {
                    websocket: {
                        getStates: () => ({ 'light.kitchen': entity }),
                    },
                },
            },
            res,
        );

        const result = res.json.mock.calls[0][0] as string[];
        expect(result).toContain('attributes.supported_color_modes');
        expect(result).toContain('attributes.supported_color_modes.0');
    });
});
