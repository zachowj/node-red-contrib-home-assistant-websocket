import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import triggerStateNode from '../../../../src/nodes/trigger-state';
import { entity } from '../../../helpers/controllerTestUtils';
import {
    buildExposedNode,
    disabledStatus,
    ExposedNodeKind,
    exposedNodeKinds,
    shownStatus,
} from '../../../helpers/exposedNodes';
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
import {
    createWatchedEntitiesHarness,
    errors,
    flush,
    redStatus,
    watching,
} from '../../../helpers/watchedEntitiesHarness';

setupNodeHarnessGlobals();

const ENTITY_ID = 'sensor.kitchen_temperature';
const states = {
    'light.kitchen': entity('light.kitchen', 'off'),
    [ENTITY_ID]: entity(ENTITY_ID, '21.5'),
};

function config(overrides: Record<string, any> = {}) {
    return fixtureConfig('trigger-state', 'trigger-state-default', {
        server: SERVER_ID,
        ...overrides,
    });
}

const { setup, setupLoading, start } = createWatchedEntitiesHarness({
    config,
    constructor: triggerStateNode,
    states,
});

const testingMessage = {
    payload: {
        entity_id: ENTITY_ID,
        old_state: { state: '21' },
        new_state: { state: '22' },
    },
};

// Sends the node a message the way Node-RED does
const input = (node: RuntimeNode, message: Record<string, any>) =>
    node.emit('input', message, vi.fn(), vi.fn());

// The entity id of each message sent
const topics = (node: RuntimeNode) =>
    node.send.mock.calls.map(
        ([outputs]) => outputs.find((message: any) => message).topic,
    );

afterEach(async () => {
    await closeAllNodes();
    vi.restoreAllMocks();
});

describe('trigger-state node', function () {
    it('listens for state changes of each listed entity', function () {
        const { eventBus } = createServer(states);
        buildNode(
            triggerStateNode,
            config({
                entities: {
                    entity: [ENTITY_ID, 'light.kitchen'],
                    substring: [],
                    regex: [],
                },
            }),
        );

        expect(
            eventBus.listenerCount(`ha_events:state_changed:${ENTITY_ID}`),
        ).toBe(1);
        expect(
            eventBus.listenerCount('ha_events:state_changed:light.kitchen'),
        ).toBe(1);
        expect(eventBus.listenerCount('ha_events:state_changed')).toBe(0);
    });

    it.each([
        ['substring', { entity: [], substring: ['kitchen'], regex: [] }],
        ['regex', { entity: [ENTITY_ID], substring: [], regex: ['^sensor'] }],
    ])(
        'listens for every state change when a %s is set',
        function (_name, entities) {
            const { eventBus } = createServer(states);
            buildNode(triggerStateNode, config({ entities }));

            expect(eventBus.listenerCount('ha_events:state_changed')).toBe(1);
            expect(
                eventBus.listenerCount(`ha_events:state_changed:${ENTITY_ID}`),
            ).toBe(0);
        },
    );

    it.each([
        ['IDs', { entity: [ENTITY_ID, 'light.kitchen'] }],
        ['a substring', { substring: ['kitchen'] }],
        ['a regex', { regex: ['kitchen'] }],
        ['an ID with spaces', { entity: [` ${ENTITY_ID}`, 'light.kitchen '] }],
    ])('sends changes of the entities named by %s', async (_name, entities) => {
        const { change, node } = setup(watching(entities));

        await change(ENTITY_ID);
        await change('light.hall');
        await change('light.kitchen');

        expect(topics(node)).toEqual([ENTITY_ID, 'light.kitchen']);
    });

    it('sends one message for a repeated ID', async function () {
        const { change, node } = setup(
            watching({ entity: [ENTITY_ID, ENTITY_ID] }),
        );

        await change(ENTITY_ID);

        expect(topics(node)).toEqual([ENTITY_ID]);
    });

    it('ignores a blank entry next to an entity', async function () {
        const { change, node } = setup(
            watching({ entity: [ENTITY_ID, ''], substring: [''] }),
        );

        await change('light.kitchen');
        await change(ENTITY_ID);

        expect(topics(node)).toEqual([ENTITY_ID]);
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

    it('reports each invalid regex once and watches the rest', async function () {
        const { change, node } = setup(
            watching({ entity: [ENTITY_ID], regex: ['[', '^light', '('] }),
        );

        expect(errors(node)).toEqual(['Invalid regex: [', 'Invalid regex: (']);
        expect(node.status).toHaveBeenLastCalledWith(redStatus);

        await change(ENTITY_ID);
        await change('light.kitchen');
        await change('switch.kitchen');

        expect(topics(node)).toEqual([ENTITY_ID, 'light.kitchen']);
        expect(node.error).toHaveBeenCalledTimes(2);
    });

    it('does not start with only invalid regexes', function () {
        const { eventBus, node, run } = start({ regex: ['[', '('] });

        expect(run).toThrow('Invalid regex: [, (');
        expect(node.status).toHaveBeenCalledWith(redStatus);
        expect(eventBus.listenerCount('ha_events:state_changed')).toBe(0);
    });

    describe('with input enabled', function () {
        it('runs a testing message through the constraints', async function () {
            createServer(states);
            const node = buildNode(
                triggerStateNode,
                config({ enableInput: true }),
            );

            node.emit('input', testingMessage);

            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it.each([
            ['an ID with spaces', { entity: [` ${ENTITY_ID} `] }],
            ['an ID next to a blank', { entity: [ENTITY_ID, ''] }],
            ['a regex', { regex: ['^sensor'] }],
        ])(
            'runs a testing message only for the entities named by %s',
            async (_name, entities) => {
                const { node } = setup({
                    ...watching(entities),
                    enableInput: true,
                });

                node.emit('input', {
                    payload: {
                        ...testingMessage.payload,
                        entity_id: 'light.kitchen',
                    },
                });
                node.emit('input', testingMessage);
                await flush();

                expect(topics(node)).toEqual([ENTITY_ID]);
            },
        );

        it('stops sending while disabled', async function () {
            createServer(states);
            const node = buildNode(
                triggerStateNode,
                config({ enableInput: true }),
            );

            node.emit('input', { payload: 'disable' });
            node.emit('input', testingMessage);
            await flush();
            expect(node.send).not.toHaveBeenCalled();

            node.emit('input', { payload: 'enable' });
            node.emit('input', testingMessage);
            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it('shows "disabled" and sends nothing between disable and enable messages when not exposed', async function () {
            const { change, eventBus, node } = setup({ enableInput: true });
            eventBus.emit(ClientEvent.Running);
            await flush();

            input(node, { payload: 'disable' });
            await flush();
            expect(shownStatus(node)).toEqual(disabledStatus);
            await change(ENTITY_ID);
            expect(node.send).not.toHaveBeenCalled();

            input(node, { payload: 'enable' });
            await flush();
            expect(shownStatus(node).text).toBe(
                'home-assistant.status.running',
            );
            await change(ENTITY_ID);
            expect(topics(node)).toEqual([ENTITY_ID]);
        });

        it('updates its switch from disable and enable messages when exposed', async function () {
            const { node, switchNode, websocket } = await buildExposedNode(
                exposedNodeKinds.find(
                    ({ name }) => name === 'trigger-state',
                ) as ExposedNodeKind,
                { enableInput: true },
            );
            const switchUpdates = () =>
                vi
                    .mocked(websocket.send)
                    .mock.calls.map(([payload]) => payload as any)
                    .filter(({ node_id: id }) => id === switchNode.id)
                    .map(({ state, type }) => ({ state, type }));

            input(node, { payload: 'disable' });
            await flush();
            expect(switchUpdates()).toEqual([
                { state: false, type: 'nodered/entity' },
            ]);
            expect(shownStatus(node)).toEqual(disabledStatus);
            input(node, testingMessage);
            await flush();
            expect(node.send).not.toHaveBeenCalled();

            input(node, { payload: 'enable' });
            await flush();
            expect(switchUpdates()).toEqual([
                { state: false, type: 'nodered/entity' },
                { state: true, type: 'nodered/entity' },
            ]);
            input(node, testingMessage);
            await flush();
            expect(topics(node)).toEqual([ENTITY_ID]);
        });
    });

    it('ignores input when input is not enabled', async function () {
        createServer(states);
        const node = buildNode(triggerStateNode, config());

        node.emit('input', testingMessage);
        await flush();

        expect(node.send).not.toHaveBeenCalled();
    });

    describe('output initially', function () {
        it('sends the current states once Home Assistant is running', async function () {
            createServer(states);
            const node = buildNode(
                triggerStateNode,
                config({ outputInitially: true }),
            );

            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it('waits for the first connection when Home Assistant is not running yet', async function () {
            const { eventBus, websocket } = createServer(states);
            websocket.isHomeAssistantRunning = false;
            const node = buildNode(
                triggerStateNode,
                config({ outputInitially: true }),
            );
            await flush();
            expect(node.send).not.toHaveBeenCalled();

            websocket.isHomeAssistantRunning = true;
            eventBus.emit(ClientEvent.InitialConnectionReady);

            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it('waits for the state of the entity it is exposed as', async function () {
            createServer(states);
            createEntityConfig('webhook', 'webhook-switch');
            const node = buildNode(
                triggerStateNode,
                config({
                    outputInitially: true,
                    exposeAsEntityConfig: 'webhook-switch',
                }),
            );

            await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        });

        it('sends the current states in list order, once each', async function () {
            const { node } = setup({
                ...watching({
                    entity: [ENTITY_ID, 'light.kitchen', ENTITY_ID],
                }),
                outputInitially: true,
            });
            await flush();

            expect(topics(node)).toEqual([ENTITY_ID, 'light.kitchen']);
        });

        it('sends the current states of entities that match a regex', async function () {
            const { node } = setup({
                ...watching({ regex: ['^light'] }),
                outputInitially: true,
            });
            await flush();

            expect(topics(node)).toEqual(['light.kitchen']);
        });

        describe.each([
            ['its own enabled state', ''],
            ["its exposed entity's enabled state", 'webhook-switch'],
        ])('while %s is loading', (_name, exposeAsEntityConfig) => {
            const loading = (enabled: boolean) =>
                setupLoading({
                    enabled,
                    exposeAsEntityConfig,
                    outputInitially: true,
                });

            it('sends once it is known to be enabled', async function () {
                const { load, node } = loading(true);
                await flush();
                expect(node.send).not.toHaveBeenCalled();

                await load();

                expect(topics(node)).toEqual([ENTITY_ID]);
            });

            it('sends nothing when it turns out to be disabled', async function () {
                const { load, node } = loading(false);

                await load();

                expect(node.send).not.toHaveBeenCalled();
            });
        });

        it('sends nothing when the node is disabled', async function () {
            createServer(states);
            const node = buildNode(
                triggerStateNode,
                config({ outputInitially: true, enableInput: true }),
            );
            node.emit('input', { payload: 'disable' });
            await flush();

            expect(node.send).not.toHaveBeenCalled();
        });
    });
});
