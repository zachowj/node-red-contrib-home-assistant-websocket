import { expect, vi } from 'vitest';

import storageService from '../../src/common/services/StorageService';
import type { WatchedEntitiesConfig } from '../../src/common/watchedEntities/types';
import { entity } from './controllerTestUtils';
import {
    buildNode,
    createEntityConfig,
    createServer,
    RuntimeNode,
} from './nodeHarness';

export const redStatus = expect.objectContaining({
    fill: 'red',
    shape: 'ring',
});

export const errors = (node: RuntimeNode) =>
    node.error.mock.calls.map(([error]) => error.message);

export async function flush() {
    for (let i = 0; i < 5; i++) {
        await new Promise((resolve) => setImmediate(resolve));
    }
}

// Names the watched entities, with the lists left out empty
export const watching = (entities: Partial<WatchedEntitiesConfig>) => ({
    entities: { entity: [], substring: [], regex: [], ...entities },
});

/**
 * Setups shared by the nodes that send the state changes of the entities they
 * watch. Restore all mocks after a test that uses `setupLoading`.
 */
export function createWatchedEntitiesHarness({
    config,
    constructor,
    states,
}: {
    config: (overrides?: Record<string, any>) => Record<string, any>;
    constructor: (this: any, config: any) => void;
    states: Record<string, unknown>;
}) {
    function setup(overrides?: Record<string, any>) {
        const { eventBus, websocket } = createServer(states);
        const node = buildNode(constructor, config(overrides));

        return {
            // Sends a state change the way Home Assistant does
            change: async (entityId: string) => {
                websocket.onClientEvents({
                    event_type: 'state_changed',
                    data: {
                        entity_id: entityId,
                        old_state: entity(entityId, 'before'),
                        new_state: entity(entityId, 'after'),
                    },
                } as never);
                await flush();
            },
            eventBus,
            node,
        };
    }

    // For a node that is expected not to start: `run` calls its constructor
    function start(entities: Partial<WatchedEntitiesConfig>) {
        const { eventBus } = createServer(states);
        const node = new RuntimeNode();

        return {
            eventBus,
            node,
            run: () => constructor.call(node, config(watching(entities))),
        };
    }

    // Builds the node while the storage that holds its enabled state is still
    // loading. The state is the exposed entity's, or else the node's own.
    function setupLoading({
        enabled,
        exposeAsEntityConfig = '',
        ...overrides
    }: {
        enabled: boolean;
        exposeAsEntityConfig?: string;
        [key: string]: any;
    }) {
        const nodeConfig = config({ exposeAsEntityConfig, ...overrides });
        const stateId = exposeAsEntityConfig || nodeConfig.id;
        let resolveStorage = () => {};
        const isReady = vi
            .spyOn(storageService, 'isReady')
            .mockReturnValue(false);
        vi.spyOn(storageService, 'attach').mockReturnValue(
            new Promise((resolve) => (resolveStorage = resolve)),
        );
        vi.spyOn(storageService, 'getNodeData').mockImplementation(((
            id: string,
            key: string,
        ) =>
            id === stateId && key === 'isEnabled'
                ? enabled
                : undefined) as any);
        const { eventBus, websocket } = createServer(states);
        if (exposeAsEntityConfig) {
            createEntityConfig('webhook', exposeAsEntityConfig);
        }
        const node = buildNode(constructor, nodeConfig);

        return {
            eventBus,
            load: async () => {
                isReady.mockReturnValue(true);
                resolveStorage();
                await flush();
            },
            node,
            websocket,
        };
    }

    return { setup, setupLoading, start };
}
