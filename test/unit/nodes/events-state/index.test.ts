import { afterEach, describe, expect, it, vi } from 'vitest';

import storageService from '../../../../src/common/services/StorageService';
import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import eventsStateNode from '../../../../src/nodes/events-state';
import { entity } from '../../../helpers/controllerTestUtils';
import {
    buildNode,
    closeAllNodes,
    createEntityConfig,
    createServer,
    fixtureConfig,
    RuntimeNode,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

const states = {
    'light.hall': entity('light.hall', 'on'),
    'light.kitchen': entity('light.kitchen', 'off'),
    'sensor.kitchen': entity('sensor.kitchen', '21.5'),
};

function config({
    entities,
    ...overrides
}: {
    entities?: { entity?: string[]; substring?: string[]; regex?: string[] };
    [key: string]: any;
} = {}) {
    return fixtureConfig('events-state', 'events-state-default', {
        server: SERVER_ID,
        entities: {
            entity: entities ? [] : ['light.hall'],
            substring: [],
            regex: [],
            ...entities,
        },
        ...overrides,
    });
}

async function flush() {
    for (let i = 0; i < 5; i++) {
        await new Promise((resolve) => setImmediate(resolve));
    }
}

// The entity id of each message sent, from the fixture's `topic` output
const topics = (node: RuntimeNode) =>
    node.send.mock.calls.map(([[message]]) => message.topic);

const errors = (node: RuntimeNode) =>
    node.error.mock.calls.map(([error]) => error.message);

const redStatus = expect.objectContaining({ fill: 'red', shape: 'ring' });

function setup(overrides?: Parameters<typeof config>[0]) {
    const { eventBus, websocket } = createServer(states);
    const node = buildNode(eventsStateNode, config(overrides));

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

// Runs the constructor on a node that is expected not to start
function start(entities: { entity?: string[]; regex?: string[] }) {
    const { eventBus } = createServer(states);
    const node = new RuntimeNode();

    return {
        eventBus,
        node,
        run: () =>
            eventsStateNode.call(node as any, config({ entities }) as any),
    };
}

afterEach(async () => {
    await closeAllNodes();
    vi.restoreAllMocks();
});

describe('events-state node', function () {
    it.each([
        ['IDs', { entity: ['light.hall', 'light.kitchen'] }],
        ['a substring', { substring: ['light.'] }],
        ['a regex', { regex: ['^light'] }],
        ['an ID with spaces', { entity: [' light.hall', 'light.kitchen '] }],
    ])('sends changes of the entities named by %s', async (_name, entities) => {
        const { change, node } = setup({ entities });

        await change('light.hall');
        await change('sensor.kitchen');
        await change('light.kitchen');

        expect(topics(node)).toEqual(['light.hall', 'light.kitchen']);
    });

    it('sends one message for a repeated ID', async function () {
        const { change, node } = setup({
            entities: { entity: ['light.hall', 'light.hall'] },
        });

        await change('light.hall');

        expect(topics(node)).toEqual(['light.hall']);
    });

    it('ignores a blank entry next to an entity', async function () {
        const { change, node } = setup({
            entities: { entity: ['light.hall', ''], substring: [''] },
        });

        await change('light.kitchen');
        await change('light.hall');

        expect(topics(node)).toEqual(['light.hall']);
    });

    it.each([
        ['no entries', {}],
        ['only blanks', { entity: ['', ' '], substring: [''], regex: [' '] }],
    ])('requires an entity with %s', (_name, entities) => {
        const { eventBus, node, run } = start(entities);

        expect(run).toThrow('An entity is required');
        expect(node.status).toHaveBeenCalledWith(redStatus);
        expect(eventBus.listenerCount('ha_events:state_changed')).toBe(0);
    });

    it('requires an entity when an old node never had one', function () {
        createServer(states);
        const old = {
            ...config(),
            entities: undefined,
            entityIdType: 'exact',
            version: 5,
        };

        expect(() =>
            eventsStateNode.call(new RuntimeNode() as any, old as any),
        ).toThrow('An entity is required');
    });

    it('reports each invalid regex once and watches the rest', async function () {
        const { change, node } = setup({
            entities: { entity: ['light.hall'], regex: ['[', '^sensor', '('] },
        });

        expect(errors(node)).toEqual(['Invalid regex: [', 'Invalid regex: (']);
        expect(node.status).toHaveBeenLastCalledWith(redStatus);

        await change('light.hall');
        await change('sensor.kitchen');
        await change('light.kitchen');

        expect(topics(node)).toEqual(['light.hall', 'sensor.kitchen']);
        expect(node.error).toHaveBeenCalledTimes(2);
    });

    it('does not start with only invalid regexes', function () {
        const { eventBus, node, run } = start({ regex: ['[', '('] });

        expect(run).toThrow('Invalid regex: [, (');
        expect(node.status).toHaveBeenCalledWith(redStatus);
        expect(eventBus.listenerCount('ha_events:state_changed')).toBe(0);
    });

    describe('output initially', function () {
        it('sends the current states in list order, once each', async function () {
            const { node } = setup({
                entities: {
                    entity: ['sensor.kitchen', 'light.hall', 'sensor.kitchen'],
                },
                outputInitially: true,
            });
            await flush();

            expect(topics(node)).toEqual(['sensor.kitchen', 'light.hall']);
        });

        it('sends the current states of entities that match a regex', async function () {
            const { node } = setup({
                entities: { regex: ['kitchen$'] },
                outputInitially: true,
            });
            await flush();

            expect(topics(node)).toEqual(['light.kitchen', 'sensor.kitchen']);
        });

        it('waits for the first connection when Home Assistant is not running yet', async function () {
            const { eventBus, websocket } = createServer(states);
            websocket.isHomeAssistantRunning = false;
            const node = buildNode(
                eventsStateNode,
                config({ outputInitially: true }),
            );
            await flush();
            expect(node.send).not.toHaveBeenCalled();

            websocket.isHomeAssistantRunning = true;
            eventBus.emit(ClientEvent.InitialConnectionReady);
            await flush();

            expect(topics(node)).toEqual(['light.hall']);
        });

        it('sends nothing when the option is off', async function () {
            const { node } = setup();
            await flush();

            expect(node.send).not.toHaveBeenCalled();
        });

        it('sends although the state is the same', async function () {
            const { node } = setup({
                outputInitially: true,
                outputOnlyOnStateChange: true,
            });
            await flush();

            expect(topics(node)).toEqual(['light.hall']);
        });

        it('does not start a "for" timer', async function () {
            const { node } = setup({
                outputInitially: true,
                for: '5',
                forUnits: 'milliseconds',
            });
            await new Promise((resolve) => setTimeout(resolve, 30));

            expect(node.send).not.toHaveBeenCalled();
        });

        describe('while the enabled state of its exposed entity is loading', function () {
            function setupLoading({ enabled }: { enabled: boolean }) {
                let resolveStorage = () => {};
                const isReady = vi
                    .spyOn(storageService, 'isReady')
                    .mockReturnValue(false);
                vi.spyOn(storageService, 'attach').mockReturnValue(
                    new Promise((resolve) => (resolveStorage = resolve)),
                );
                vi.spyOn(storageService, 'getNodeData').mockImplementation(((
                    _id: string,
                    key: string,
                ) => (key === 'isEnabled' ? enabled : undefined)) as any);
                createServer(states);
                createEntityConfig('webhook', 'webhook-switch');
                const node = buildNode(
                    eventsStateNode,
                    config({
                        outputInitially: true,
                        exposeAsEntityConfig: 'webhook-switch',
                    }),
                );

                return {
                    load: async () => {
                        isReady.mockReturnValue(true);
                        resolveStorage();
                        await flush();
                    },
                    node,
                };
            }

            it('sends once it is known to be enabled', async function () {
                const { load, node } = setupLoading({ enabled: true });
                await flush();
                expect(node.send).not.toHaveBeenCalled();

                await load();

                expect(topics(node)).toEqual(['light.hall']);
            });

            it('sends nothing when it turns out to be disabled', async function () {
                const { load, node } = setupLoading({ enabled: false });

                await load();

                expect(node.send).not.toHaveBeenCalled();
            });

            it('sends nothing when the node closed meanwhile', async function () {
                const { load, node } = setupLoading({ enabled: true });
                node.emit('close', false, () => {});

                await load();

                expect(node.send).not.toHaveBeenCalled();
            });
        });
    });
});
