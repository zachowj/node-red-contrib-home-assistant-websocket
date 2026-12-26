import { afterEach, describe, expect, it, vi } from 'vitest';

import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import eventsStateNode from '../../../../src/nodes/events-state';
import { entity } from '../../../helpers/controllerTestUtils';
import {
    buildNode,
    closeAllNodes,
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

const states = {
    'light.hall': entity('light.hall', 'on'),
    'light.kitchen': entity('light.kitchen', 'off'),
    'sensor.kitchen': entity('sensor.kitchen', '21.5'),
};

function config(overrides: Record<string, any> = {}) {
    return fixtureConfig('events-state', 'events-state-default', {
        server: SERVER_ID,
        ...watching({ entity: ['light.hall'] }),
        ...overrides,
    });
}

const { setup, setupLoading, start } = createWatchedEntitiesHarness({
    config,
    constructor: eventsStateNode,
    states,
});

// The entity id of each message sent, from the fixture's `topic` output
const topics = (node: RuntimeNode) =>
    node.send.mock.calls.map(([[message]]) => message.topic);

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
        const { change, node } = setup(watching(entities));

        await change('light.hall');
        await change('sensor.kitchen');
        await change('light.kitchen');

        expect(topics(node)).toEqual(['light.hall', 'light.kitchen']);
    });

    it('sends one message for a repeated ID', async function () {
        const { change, node } = setup(
            watching({ entity: ['light.hall', 'light.hall'] }),
        );

        await change('light.hall');

        expect(topics(node)).toEqual(['light.hall']);
    });

    it('ignores a blank entry next to an entity', async function () {
        const { change, node } = setup(
            watching({ entity: ['light.hall', ''], substring: [''] }),
        );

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
        const { change, node } = setup(
            watching({ entity: ['light.hall'], regex: ['[', '^sensor', '('] }),
        );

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
                ...watching({
                    entity: ['sensor.kitchen', 'light.hall', 'sensor.kitchen'],
                }),
                outputInitially: true,
            });
            await flush();

            expect(topics(node)).toEqual(['sensor.kitchen', 'light.hall']);
        });

        it('sends the current states of entities that match a regex', async function () {
            const { node } = setup({
                ...watching({ regex: ['kitchen$'] }),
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
            const loading = (enabled: boolean) =>
                setupLoading({
                    enabled,
                    exposeAsEntityConfig: 'webhook-switch',
                    outputInitially: true,
                });

            it('sends once it is known to be enabled', async function () {
                const { load, node } = loading(true);
                await flush();
                expect(node.send).not.toHaveBeenCalled();

                await load();

                expect(topics(node)).toEqual(['light.hall']);
            });

            it('sends nothing when it turns out to be disabled', async function () {
                const { load, node } = loading(false);

                await load();

                expect(node.send).not.toHaveBeenCalled();
            });

            it('sends nothing when the node closed meanwhile', async function () {
                const { load, node } = loading(true);
                node.emit('close', false, () => {});

                await load();

                expect(node.send).not.toHaveBeenCalled();
            });
        });
    });
});
