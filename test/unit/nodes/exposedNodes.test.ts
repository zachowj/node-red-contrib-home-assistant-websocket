import { EventEmitter } from 'events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IntegrationState } from '../../../src/common/integration/Integration';
import { RED } from '../../../src/globals';
import { ClientEvent } from '../../../src/homeAssistant/Websocket';
import {
    buildExposedNode,
    connectionStatus,
    disabledStatus,
    exposedNodeKind,
    exposedNodeKinds,
    registeredStatus,
    registrationFailedStatus,
    shownStatus,
} from '../../helpers/exposedNodes';
import {
    buildNode,
    closeAllNodes,
    fixtureConfig,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../helpers/nodeHarness';
import {
    createWatchedEntitiesHarness,
    flush,
    watching,
} from '../../helpers/watchedEntitiesHarness';

setupNodeHarnessGlobals();

afterEach(async () => {
    await closeAllNodes();
    vi.restoreAllMocks();
});

const running = connectionStatus('green', 'running');

const message = { payload: 'from Home Assistant' };

describe.each(exposedNodeKinds)('exposed node: $name', (row) => {
    it('shows "disabled" while its switch is off, then its last status', async function () {
        const { eventBus, node, turnSwitch } = await buildExposedNode(row);
        eventBus.emit(ClientEvent.Running);
        await flush();
        const before = shownStatus(node);

        await turnSwitch(false);
        expect(shownStatus(node)).toEqual(disabledStatus);

        await turnSwitch(true);
        expect(shownStatus(node)).toEqual(before ?? {});
    });

    it('sends a message when Home Assistant triggers it', async function () {
        const { node, trigger } = await buildExposedNode(row);

        await trigger({ output_path: '1', message });

        expect(node.send).toHaveBeenCalledExactlyOnceWith(message);
        expect(shownStatus(node)).toEqual({
            fill: 'green',
            shape: 'dot',
            text: expect.stringMatching(/^triggered/),
        });
    });

    it('ignores a trigger from Home Assistant while its switch is off', async function () {
        const { node, trigger, turnSwitch } = await buildExposedNode(row);
        await turnSwitch(false);

        await trigger({ output_path: '1', message });

        expect(node.send).not.toHaveBeenCalled();
        expect(shownStatus(node)).toEqual(disabledStatus);
    });

    it('runs as not exposed when its entity config is missing', async function () {
        const { eventBus, node, switchNode } = await buildExposedNode(row, {
            exposeAsEntityConfig: 'missing',
        });

        switchNode.emit('automation_triggered', { output_path: '1', message });
        eventBus.emit(ClientEvent.Running);
        await flush();

        expect(node.error).not.toHaveBeenCalled();
        expect(node.send).not.toHaveBeenCalledWith(message);
        expect(shownStatus(node)).not.toEqual(disabledStatus);
    });

    it('shows a failed switch registration until the switch registers', async function () {
        const { emit, node, reply } = await buildExposedNode(
            row,
            {},
            { holdReplies: true },
        );

        const before = shownStatus(node);

        await reply('switch', 'fail');
        expect(shownStatus(node)).toEqual(registrationFailedStatus);

        await emit(ClientEvent.Integration, IntegrationState.Loaded);
        expect(shownStatus(node)).toEqual(registrationFailedStatus);
        await reply('switch', 'succeed');
        expect(shownStatus(node)).toEqual(before ?? running);
    });

    it('shows an error in handling a trigger from Home Assistant', async function () {
        const { node, trigger } = await buildExposedNode(row);
        node.send.mockImplementation(() => {
            throw new Error('Nope');
        });

        await trigger({ output_path: '1', message });

        expect(node.error).toHaveBeenCalledOnce();
        expect(shownStatus(node)).toMatchObject({ fill: 'red', shape: 'ring' });
    });
});

describe('the status of an exposed node', function () {
    const build = (name: string, config: Record<string, any> = {}) =>
        buildExposedNode(exposedNodeKind(name), config, { holdReplies: true });

    it.each(['zone', 'tag', 'trigger-state'])(
        '%s shows "running" and not "registered"',
        async function (name) {
            const { emit, node, reply } = await build(name);
            await reply('switch', 'succeed');
            expect(shownStatus(node)).toEqual(running);

            await emit(ClientEvent.Running);
            expect(shownStatus(node)).toEqual(running);
        },
    );

    it('keeps the next run of the time node when the switch registers', async function () {
        const { node, reply } = await build('time');
        const nextRun = shownStatus(node);
        expect(nextRun.text).toMatch(/^next/i);

        await reply('switch', 'succeed');

        expect(shownStatus(node)).toEqual(nextRun);
    });

    describe.each([
        ['time', /^next/i],
        ['events: calendar', /^no events/],
    ])('what the %s node waits for', function (name, idleText) {
        const idle = expect.objectContaining({
            text: expect.stringMatching(idleText),
        });

        it('gives way to a switch failure and comes back when it clears', async function () {
            const { emit, node, reply } = await build(name);
            expect(shownStatus(node)).toEqual(idle);

            await reply('switch', 'fail');
            expect(shownStatus(node)).toEqual(registrationFailedStatus);

            await emit(ClientEvent.Integration, IntegrationState.Loaded);
            await reply('switch', 'succeed');
            expect(shownStatus(node)).toEqual(idle);
        });

        it('does not hide a switch failure from before it', async function () {
            const { emit, node, reply } = await buildExposedNode(
                exposedNodeKind(name),
                {},
                {
                    holdReplies: true,
                    beforeNode: ({ reply }) => reply('switch', 'fail'),
                },
            );
            expect(shownStatus(node)).toEqual(registrationFailedStatus);

            await emit(ClientEvent.Integration, IntegrationState.Loaded);
            await reply('switch', 'succeed');
            expect(shownStatus(node)).toEqual(idle);
        });
    });

    it('does not show the next run of the time node while Home Assistant is away', async function () {
        const { emit, eventBus, node } = await build('time');
        const disconnected = connectionStatus('red', 'disconnected');
        await emit(ClientEvent.Close);
        expect(shownStatus(node)).toEqual(disconnected);

        eventBus.emit(`ha_events:state_changed:${node.config.entityId}`, {
            event: { new_state: {} },
        });
        await flush();
        expect(shownStatus(node)).toEqual(disconnected);

        await emit(ClientEvent.Running);
        await emit(ClientEvent.Ready);
        expect(shownStatus(node).text).toMatch(/^next/i);
    });

    describe('when the timer of the time node fires', function () {
        beforeEach(function () {
            // `flush` needs the real `setImmediate`
            vi.useFakeTimers({
                now: new Date(2026, 5, 15, 12),
                toFake: ['Date', 'setTimeout', 'clearTimeout'],
            });
        });

        afterEach(function () {
            vi.useRealTimers();
        });

        const buildTimer = async (config: Record<string, any> = {}) => {
            const built = await build('time', config);
            const setTime = async (state: string) => {
                const { entityId } = built.node.config;
                built.websocket.states[entityId].state = state;
                built.eventBus.emit(`ha_events:state_changed:${entityId}`, {
                    event: { new_state: {} },
                });
                await flush();
            };
            await setTime('12:30:00');

            return {
                ...built,
                setTime,
                fire: async () => {
                    await vi.advanceTimersByTimeAsync(30 * 60_000);
                    await flush();
                },
                registerSwitch: async () => {
                    await built.emit(
                        ClientEvent.Integration,
                        IntegrationState.Loaded,
                    );
                    await built.reply('switch', 'succeed');
                },
            };
        };

        it('keeps a switch failure on a daily node', async function () {
            const { fire, node, registerSwitch, reply } = await buildTimer({
                repeatDaily: true,
            });
            await reply('switch', 'fail');

            await fire();
            expect(node.send).toHaveBeenCalledOnce();
            expect(shownStatus(node)).toEqual(registrationFailedStatus);

            await registerSwitch();
            expect(shownStatus(node).text).toMatch(/^sent.*next/i);
        });

        it.each([
            ['forgets the run of a one-off node', false, /running$/],
            ['shows the run after it on a daily node', true, /^next.*16/i],
        ])(
            '%s that passed while the switch was off',
            async function (_name, repeatDaily, expected) {
                const { fire, node, registerSwitch, reply, switchNode } =
                    await buildTimer({ repeatDaily });
                await reply('switch', 'fail');
                await switchNode.state.setEnabled(false);
                await fire();
                expect(node.send).not.toHaveBeenCalled();
                expect(shownStatus(node)).toEqual(disabledStatus);

                await switchNode.state.setEnabled(true);
                await registerSwitch();
                expect(shownStatus(node).text).toMatch(expected);
            },
        );

        it('forgets the run when its time became invalid while the switch was off', async function () {
            const { node, registerSwitch, reply, setTime, switchNode } =
                await buildTimer();
            await reply('switch', 'fail');
            await switchNode.state.setEnabled(false);
            await setTime('unavailable');

            await switchNode.state.setEnabled(true);
            await registerSwitch();
            expect(shownStatus(node)).toEqual(running);
        });
    });

    it("keeps the node's work when a switch failure comes and goes", async function () {
        const { emit, node, reply, trigger } = await build('zone');
        await trigger({ output_path: '1', message });
        const triggered = shownStatus(node);

        await reply('switch', 'fail');
        expect(shownStatus(node)).toEqual(triggered);

        await emit(ClientEvent.Running);
        expect(shownStatus(node)).toEqual(registrationFailedStatus);
        await trigger({ output_path: '1', message });
        await emit(ClientEvent.Integration, IntegrationState.Loaded);
        await reply('switch', 'succeed');
        expect(shownStatus(node)).toEqual(triggered);

        await emit(ClientEvent.Running);
        expect(shownStatus(node)).toEqual(running);
    });

    it('shows the connection before a switch failure while Home Assistant is away', async function () {
        const { emit, node, reply } = await build('zone');
        await reply('switch', 'fail');

        await emit(ClientEvent.Close);
        expect(shownStatus(node)).toEqual(
            connectionStatus('red', 'disconnected'),
        );
        await emit(ClientEvent.Connecting);
        expect(shownStatus(node)).toEqual(
            connectionStatus('yellow', 'connecting'),
        );
        await emit(ClientEvent.Open);
        expect(shownStatus(node)).toEqual(registrationFailedStatus);

        await emit(ClientEvent.Integration, IntegrationState.Loaded);
        await reply('switch', 'succeed');
        expect(shownStatus(node)).toEqual(
            connectionStatus('green', 'connected'),
        );
    });

    it('holds a switch failure that arrives before the connection status', async function () {
        const { emit, node, reply } = await build('zone');
        await emit(ClientEvent.Connecting);

        await reply('switch', 'fail');
        expect(shownStatus(node)).toEqual(
            connectionStatus('yellow', 'connecting'),
        );

        await emit(ClientEvent.Open);
        expect(shownStatus(node)).toEqual(registrationFailedStatus);
    });

    it.each(['succeed', 'fail'] as const)(
        'follows the rules for a switch whose registration already did %s',
        async function (result) {
            const { node } = await buildExposedNode(
                exposedNodeKind('zone'),
                {},
                {
                    holdReplies: true,
                    beforeNode: ({ reply }) => reply('switch', result),
                },
            );

            expect(shownStatus(node)).toEqual(
                result === 'fail' ? registrationFailedStatus : running,
            );
        },
    );

    it('shows a switch failure on every node that shares the switch', async function () {
        const { emit, node, reply, switchNode } = await build('zone');
        const other = buildNode(
            exposedNodeKind('time').constructor,
            fixtureConfig('time', 'time-default', {
                server: SERVER_ID,
                exposeAsEntityConfig: switchNode.id,
            }),
        );
        await flush();
        const nextRun = shownStatus(other);

        await reply('switch', 'fail');
        expect(shownStatus(node)).toEqual(registrationFailedStatus);
        expect(shownStatus(other)).toEqual(registrationFailedStatus);

        await emit(ClientEvent.Integration, IntegrationState.Loaded);
        await reply('switch', 'succeed');
        expect(shownStatus(node)).toEqual(running);
        expect(shownStatus(other)).toEqual(nextRun);
    });

    describe('while the switch is off', function () {
        it('holds a failure until the switch is on', async function () {
            const { emit, node, reply, switchNode } = await build('zone');
            await reply('switch', 'succeed');
            await switchNode.state.setEnabled(false);
            await emit(ClientEvent.Integration, IntegrationState.Unloaded);
            await emit(ClientEvent.Integration, IntegrationState.Loaded);

            await reply('switch', 'fail');
            expect(shownStatus(node)).toEqual(disabledStatus);

            await switchNode.state.setEnabled(true);
            await flush();
            expect(shownStatus(node)).toEqual(registrationFailedStatus);
        });

        it('clears a failure', async function () {
            const { emit, node, reply, switchNode } = await build('zone');
            await reply('switch', 'fail');
            await switchNode.state.setEnabled(false);
            await emit(ClientEvent.Integration, IntegrationState.Loaded);

            await reply('switch', 'succeed');
            expect(shownStatus(node)).toEqual(disabledStatus);

            await switchNode.state.setEnabled(true);
            await flush();
            expect(shownStatus(node)).toEqual(running);
        });
    });

    it.each([
        ['on', true, registrationFailedStatus],
        ['off', false, disabledStatus],
    ])(
        'shows a failure from while the enabled state loads, once the switch is known to be %s',
        async function (_position, enabled, expected) {
            const { fixture, constructor } = exposedNodeKind('events: state');
            const { setupLoading } = createWatchedEntitiesHarness({
                config: (overrides) =>
                    fixtureConfig(...fixture, {
                        server: SERVER_ID,
                        ...overrides,
                    }),
                constructor,
                states: {},
            });
            const { eventBus, load, node, websocket } = setupLoading({
                enabled,
                exposeAsEntityConfig: 'webhook-switch',
            });
            vi.spyOn(websocket, 'subscribeMessage').mockRejectedValue(
                new Error('Nope'),
            );
            eventBus.emit(ClientEvent.Running);
            eventBus.emit(ClientEvent.Integration, IntegrationState.Loaded);
            await flush();
            expect(shownStatus(node)).not.toEqual(registrationFailedStatus);

            await load();

            expect(shownStatus(node)).toEqual(expected);
        },
    );

    it('shows a config error before a switch failure', async function () {
        const { emit, node, reply } = await build('events: state', {
            ...watching({ entity: ['light.hall'], regex: ['['] }),
        });
        const configError = shownStatus(node);
        expect(configError.text).toMatch(/^error (?!registering)/);

        await reply('switch', 'fail');
        expect(shownStatus(node)).toEqual(configError);
        await emit(ClientEvent.Running);
        expect(shownStatus(node)).toEqual(configError);

        await emit(ClientEvent.Integration, IntegrationState.Loaded);
        await reply('switch', 'succeed');
        expect(shownStatus(node)).toEqual(configError);
    });

    describe.each(['webhook', 'device (trigger)', 'sentence (trigger)'])(
        'with its own registration: %s',
        function (name) {
            it("shows the switch's failure when the node registers after it", async function () {
                const { emit, node, reply } = await build(name);

                await reply('switch', 'fail');
                await reply('own', 'succeed');
                expect(shownStatus(node)).toEqual(registrationFailedStatus);

                await emit(ClientEvent.Integration, IntegrationState.Loaded);
                await reply('switch', 'succeed');
                expect(shownStatus(node)).toEqual(running);
            });

            it("shows the switch's failure when the node registered before it", async function () {
                const { node, reply } = await build(name);

                await reply('own', 'succeed');
                expect(shownStatus(node)).toEqual(registeredStatus);
                await reply('switch', 'fail');

                expect(shownStatus(node)).toEqual(registrationFailedStatus);
            });

            it.each([
                ['after', ['own', 'switch']],
                ['before', ['switch', 'own']],
            ] as const)(
                'shows its own failure when the switch registers %s it',
                async function (_order, order) {
                    const { emit, node, reply } = await build(name);

                    for (const registrant of order) {
                        await reply(
                            registrant,
                            registrant === 'own' ? 'fail' : 'succeed',
                        );
                    }
                    expect(shownStatus(node)).toEqual(registrationFailedStatus);

                    // Home Assistant can finish starting after it
                    await emit(ClientEvent.Running);
                    expect(shownStatus(node)).toEqual(registrationFailedStatus);
                },
            );

            it.each([
                ['own', 'switch', running],
                ['switch', 'own', registeredStatus],
            ] as const)(
                'shows the other failure once "%s" registers',
                async function (first, last, healthy) {
                    const { emit, node, reply } = await build(name);
                    await reply('switch', 'fail');
                    await reply('own', 'fail');
                    await emit(
                        ClientEvent.Integration,
                        IntegrationState.Loaded,
                    );

                    await reply(first, 'succeed');
                    expect(shownStatus(node)).toEqual(registrationFailedStatus);

                    await reply(last, 'succeed');
                    expect(shownStatus(node)).toEqual(healthy);
                },
            );

            it('forgets its own failure when it registers while the switch is off', async function () {
                const { emit, node, reply, switchNode } = await build(name);
                await reply('switch', 'succeed');
                await switchNode.state.setEnabled(false);
                await reply('own', 'fail');
                await emit(ClientEvent.Integration, IntegrationState.Loaded);
                await reply('own', 'succeed');
                expect(shownStatus(node)).toEqual(disabledStatus);

                await switchNode.state.setEnabled(true);
                await flush();
                expect(shownStatus(node)).toEqual(registeredStatus);
            });

            it('shows the connection status', async function () {
                const { emit, node, reply } = await build(name);
                await reply('own', 'succeed');

                await emit(ClientEvent.Close);
                expect(shownStatus(node)).toEqual(
                    connectionStatus('red', 'disconnected'),
                );
                await emit(ClientEvent.Running);
                expect(shownStatus(node)).toEqual(running);
            });
        },
    );

    it('shows which tag was scanned', async function () {
        const { eventBus, node } = await buildExposedNode(
            exposedNodeKind('tag'),
            { tags: ['__ALL_TAGS__'], devices: [] },
        );
        const translate = vi.spyOn(RED, '_');

        eventBus.emit('ha_events:tag_scanned', {
            event: { tag_id: 'front', device_id: 'device' },
            context: {},
        });
        await flush();

        expect(translate).toHaveBeenCalledWith('ha-tag.status.scanned', {
            name: 'front',
        });
        expect(shownStatus(node)).toMatchObject({
            text: expect.stringContaining('front scanned'),
        });
    });

    // The event that a node of each kind handles, and what emits it
    it.each([
        ['webhook', 'node', 'trigger'],
        ['device (trigger)', 'node', 'trigger'],
        ['sentence (trigger)', 'node', 'trigger'],
        ['number (listen)', 'number-entity', 'itegration_value_change'],
        ['tag', 'eventBus', 'ha_events:tag_scanned'],
    ])(
        '%s shows an error in handling its event',
        async function (name, emitter, event) {
            const { eventBus, node } = await buildExposedNode(
                exposedNodeKind(name),
                name === 'tag' ? { tags: ['__ALL_TAGS__'], devices: [] } : {},
            );
            node.send.mockImplementation(() => {
                throw new Error('Nope');
            });

            const target = {
                node,
                eventBus,
                'number-entity': RED.nodes.getNode('number-entity'),
            }[emitter] as unknown as EventEmitter;
            target.emit(event, {
                event: { tag_id: 'tag', device_id: 'device' },
            });
            await flush();

            expect(node.error).toHaveBeenCalledOnce();
            expect(shownStatus(node)).toMatchObject({
                fill: 'red',
                shape: 'ring',
            });
        },
    );
});
