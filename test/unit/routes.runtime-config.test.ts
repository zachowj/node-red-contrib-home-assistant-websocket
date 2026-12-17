import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { NodeType } from '../../src/const';
import { setRED } from '../../src/globals';
import { createRoutes } from '../../src/routes';

describe('runtime config route', () => {
    const PATH = '/homeassistant/runtimeConfig/:nodeId';
    const routes = new Map<string, ((...args: any[]) => any)[]>();
    const needsPermission = vi.fn((permission: string) => permission);
    const getRuntimeHaConfig = vi.fn();
    const nodes: Record<string, unknown> = {
        entity: {
            type: NodeType.EntityConfig,
            integration: { getRuntimeHaConfig },
        },
        other: { type: NodeType.Sensor, integration: { getRuntimeHaConfig } },
    };

    function get(nodeId: string) {
        const json = vi.fn();
        routes.get(PATH)!.at(-1)!({ params: { nodeId } }, { json });
        return json.mock.calls[0][0];
    }

    beforeEach(() => {
        routes.clear();
        getRuntimeHaConfig.mockReset().mockReturnValue({ max_value: 200 });
        setRED({
            auth: { needsPermission },
            httpAdmin: {
                get: (path: string, ...handlers: ((...args: any[]) => any)[]) =>
                    routes.set(path, handlers),
                post: vi.fn(),
            },
            nodes: { getNode: (id: string) => nodes[id] ?? null },
        } as unknown as NodeAPI);
        createRoutes();
    });

    it('needs permission to read flows', () => {
        expect(routes.get(PATH)![0]).toBe('flows.read');
    });

    it('returns the settings changed at runtime', () => {
        expect(get('entity')).toEqual({ max_value: 200 });
    });

    it('returns an empty result when nothing was changed', () => {
        getRuntimeHaConfig.mockReturnValue({});

        expect(get('entity')).toEqual({});
    });

    it.each(['other', 'missing'])(
        'returns an empty result for a node that is not an entity config: %s',
        (id) => {
            expect(get(id)).toEqual({});
        },
    );
});
