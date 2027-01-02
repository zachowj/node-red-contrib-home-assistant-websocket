import { EventEmitter } from 'events';
import jsonata, { Expression } from 'jsonata';
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { mock } from 'vitest-mock-extended';

import type {
    Condition,
    ConditionGroup,
} from '../../../../src/common/conditions/types';
import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import ConfigError from '../../../../src/common/errors/ConfigError';
import ClientEvents from '../../../../src/common/events/ClientEvents';
import Status from '../../../../src/common/status/Status';
import { HA_EVENTS, TimeUnit, TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import { HaEvent } from '../../../../src/homeAssistant';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import {
    ClientEvent,
    ClientState,
} from '../../../../src/homeAssistant/Websocket';
import {
    PollStateNode,
    PollStateNodeProperties,
} from '../../../../src/nodes/poll-state';
import { startListeners } from '../../../../src/nodes/poll-state/events';
import PollStateController from '../../../../src/nodes/poll-state/PollStateController';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';
import { entity, fakeExposedNode } from '../../../helpers/controllerTestUtils';
import { fakeWebsocket } from '../../../helpers/fakeWebsocket';

setupControllerTestHarnessGlobals();

const ENTITY_ID = 'binary_sensor.back_door';
const INTERVAL_ENTITY_ID = 'input_number.poll_seconds';
const STATE_CHANGED = `${HA_EVENTS}:${HaEvent.StateChanged}:${ENTITY_ID}`;

// A change that isn't a removal
const CHANGE = { event: { new_state: {} } };

const STATE_TO_PAYLOAD = [
    {
        property: 'payload',
        propertyType: 'msg',
        value: '',
        valueType: 'entityState',
    },
    {
        property: 'topic',
        propertyType: 'msg',
        value: '',
        valueType: 'triggerId',
    },
] as PollStateNodeProperties['outputProperties'];

const conditions = (...children: Condition[]): ConditionGroup => ({
    condition: 'and',
    conditions: children,
});

const stateIs = (value: string): Condition => ({
    condition: 'trigger_entity',
    state: 'new',
    property: 'state',
    operator: 'is',
    values: [{ value, valueType: 'str' }],
});

const GUARD_ID = 'input_boolean.guard';
const entityIsOn = (entityId: string, enabled?: boolean): Condition => ({
    condition: 'entity',
    entity: entityId,
    property: 'state',
    operator: 'is',
    values: [{ value: 'on', valueType: 'str' }],
    ...(enabled === false && { enabled }),
});

function setup(
    config: Partial<PollStateNodeProperties> = {},
    {
        enabled = true,
        running = true,
    }: { enabled?: boolean; running?: boolean } = {},
) {
    const node = Object.assign(new EventEmitter(), {
        id: 'poll_state',
        config: {
            entityId: ENTITY_ID,
            updateInterval: '10',
            updateIntervalType: TypedInputTypes.Number,
            updateIntervalUnits: TimeUnit.Seconds,
            outputInitially: false,
            outputOnChanged: false,
            conditions: conditions(),
            outputProperties: STATE_TO_PAYLOAD,
            ...config,
        },
        context: () => ({
            flow: { get: vi.fn() },
            global: { get: vi.fn() },
            get: vi.fn(),
        }),
        debug: vi.fn(),
        error: vi.fn(),
        send: vi.fn(),
        warn: vi.fn(),
    }) as unknown as PollStateNode;

    const states: Record<string, ReturnType<typeof entity>> = {
        [ENTITY_ID]: entity(ENTITY_ID, 'on'),
        [INTERVAL_ENTITY_ID]: entity(INTERVAL_ENTITY_ID, '30'),
    };
    const websocket = fakeWebsocket({
        connectionState: ClientState.Connected,
        isHomeAssistantRunning: running,
    });
    websocket.getState.mockImplementation(
        (entityId) => (states[entityId!] ?? null) as never,
    );
    websocket.getStates.mockReturnValue(states as never);
    const eventBus = new EventEmitter();
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus,
    });
    const status = mock<Status>();
    const clientEvents = new ClientEvents({ node, emitter: eventBus });
    const controllerDeps = createControllerDependencies(node, homeAssistant);
    const controller = new PollStateController({
        haBooleans: ['on', 'true'],
        node,
        exposedNode: fakeExposedNode(status, enabled),
        ...controllerDeps,
    });

    return {
        controller,
        eventBus,
        node,
        states,
        status,
        websocket,
        start: () =>
            startListeners({
                clientEvents,
                config: node.config,
                controller,
                homeAssistant,
                node,
                status,
            }),
        close: () =>
            new Promise<void>((resolve) => {
                let pending = node.listenerCount('close');
                node.emit('close', false, () => {
                    if (--pending === 0) resolve();
                });
            }),
        // Listeners wait for the storage service before they run
        emit: async (event: string, ...args: unknown[]) => {
            eventBus.emit(event, ...args);
            await vi.advanceTimersByTimeAsync(0);
        },
    };
}

function sent(node: PollStateNode) {
    return vi.mocked(node.send).mock.calls.map(([output]) => output);
}

describe('PollStateController', () => {
    let harness: ReturnType<typeof setup>;

    beforeAll(() => {
        vi.mocked(RED.util.prepareJSONataExpression).mockImplementation(
            (value) =>
                jsonata(value) as ReturnType<
                    typeof RED.util.prepareJSONataExpression
                >,
        );
        vi.mocked(RED.util.evaluateJSONataExpression).mockImplementation(
            (expression, message, callback) => {
                (expression as unknown as Expression).evaluate(message).then(
                    (value) => callback!(null, value),
                    (error) => callback!(error, undefined),
                );
            },
        );
    });

    beforeEach(() => {
        vi.useFakeTimers();
        harness = setup();
    });

    afterEach(async () => {
        await harness.close();
        vi.useRealTimers();
    });

    describe('onTimer', () => {
        it('sends the state on the first output without a condition', async () => {
            await harness.controller.onTimer();

            expect(sent(harness.node)).toEqual([
                [{ payload: 'on', topic: ENTITY_ID }, null],
            ]);
            expect(harness.status.setSuccess).toHaveBeenCalledWith('on');
        });

        it('sends on the first output when the conditions pass', async () => {
            harness = setup({ conditions: conditions(stateIs('on')) });

            await harness.controller.onTimer();

            expect(sent(harness.node)).toEqual([
                [{ payload: 'on', topic: ENTITY_ID }, null],
            ]);
        });

        it('sends on the second output when the conditions fail', async () => {
            harness = setup({ conditions: conditions(stateIs('off')) });

            await harness.controller.onTimer();

            expect(sent(harness.node)).toEqual([
                [null, { payload: 'on', topic: ENTITY_ID }],
            ]);
            expect(harness.status.setFailed).toHaveBeenCalledWith('on');
        });

        it('rejects and sends nothing on a condition error', async () => {
            harness = setup({
                conditions: conditions({
                    condition: 'jsonata',
                    expression: '$nope()',
                }),
            });

            await expect(harness.controller.onTimer()).rejects.toThrow();
            expect(harness.node.send).not.toHaveBeenCalled();
        });

        it('fails a missing condition entity while Home Assistant is running', async () => {
            harness = setup({ conditions: conditions(entityIsOn(GUARD_ID)) });

            await harness.controller.onTimer();

            expect(sent(harness.node)).toEqual([
                [null, { payload: 'on', topic: ENTITY_ID }],
            ]);
            expect(harness.node.warn).toHaveBeenCalledTimes(1);
        });

        it.each([
            ['an Entity condition', conditions(entityIsOn(GUARD_ID))],
            [
                'a nested Entity condition',
                conditions({
                    condition: 'not',
                    conditions: [entityIsOn(GUARD_ID)],
                }),
            ],
        ])(
            'skips the poll while Home Assistant is not running and the entity of %s is not loaded',
            async (_, tree) => {
                harness = setup({ conditions: tree }, { running: false });

                await harness.controller.onTimer();

                expect(harness.node.send).not.toHaveBeenCalled();
                expect(harness.node.warn).not.toHaveBeenCalled();
            },
        );

        it('keeps the missing entity warning for after a skipped poll', async () => {
            harness = setup(
                { conditions: conditions(entityIsOn(GUARD_ID)) },
                { running: false },
            );
            await harness.controller.onTimer();

            Object.assign(harness.websocket, { isHomeAssistantRunning: true });
            await harness.controller.onTimer();

            expect(harness.node.warn).toHaveBeenCalledTimes(1);
        });

        it.each([
            ['disabled', conditions(entityIsOn(GUARD_ID, false))],
            [
                'in a disabled group',
                conditions({
                    condition: 'and',
                    enabled: false,
                    conditions: [entityIsOn(GUARD_ID)],
                }),
            ],
        ])(
            'does not skip the poll for a missing entity of a condition that is %s',
            async (_, tree) => {
                harness = setup({ conditions: tree }, { running: false });

                await harness.controller.onTimer();

                expect(harness.node.send).toHaveBeenCalledTimes(1);
            },
        );

        it('polls while Home Assistant is not running when condition entities are loaded', async () => {
            harness = setup(
                { conditions: conditions(entityIsOn(ENTITY_ID)) },
                { running: false },
            );

            await harness.controller.onTimer();

            expect(harness.node.send).toHaveBeenCalledTimes(1);
        });

        it('sends nothing while the exposed entity is disabled', async () => {
            harness = setup({}, { enabled: false });

            await harness.controller.onTimer();

            expect(harness.node.send).not.toHaveBeenCalled();
        });
    });

    describe('interval', () => {
        it('polls the entity every interval', async () => {
            await harness.controller.onIntervalUpdate();

            await vi.advanceTimersByTimeAsync(9_999);
            expect(harness.node.send).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(1);
            expect(harness.node.send).toHaveBeenCalledTimes(1);

            await vi.advanceTimersByTimeAsync(20_000);
            expect(harness.node.send).toHaveBeenCalledTimes(3);
        });

        it.each([
            [TimeUnit.Minutes, 60_000],
            [TimeUnit.Hours, 3_600_000],
        ])('uses an interval in %s', async (units, ms) => {
            harness = setup({
                updateInterval: '1',
                updateIntervalUnits: units,
            });

            await harness.controller.onIntervalUpdate();
            await vi.advanceTimersByTimeAsync(ms - 1);
            expect(harness.node.send).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);

            expect(harness.node.send).toHaveBeenCalledTimes(1);
        });

        it('keeps the same timer when the interval has not changed', async () => {
            await harness.controller.onIntervalUpdate();
            await vi.advanceTimersByTimeAsync(5_000);

            await harness.controller.onIntervalUpdate();
            await vi.advanceTimersByTimeAsync(5_000);

            expect(harness.node.send).toHaveBeenCalledTimes(1);
            expect(vi.getTimerCount()).toBe(1);
        });

        it('restarts the timer when a JSONata interval changes', async () => {
            harness = setup({
                updateInterval: `$number($entities('${INTERVAL_ENTITY_ID}').state)`,
                updateIntervalType: TypedInputTypes.JSONata,
            });
            await harness.start();

            await vi.advanceTimersByTimeAsync(30_000);
            expect(harness.node.send).toHaveBeenCalledTimes(1);

            harness.states[INTERVAL_ENTITY_ID] = entity(
                INTERVAL_ENTITY_ID,
                '5',
            );
            await harness.emit(
                `${HA_EVENTS}:${HaEvent.StateChanged}:${INTERVAL_ENTITY_ID}`,
                CHANGE,
            );
            await vi.advanceTimersByTimeAsync(10_000);

            expect(harness.node.send).toHaveBeenCalledTimes(3);
            expect(vi.getTimerCount()).toBe(1);
        });

        it('rejects an interval that is not a number', async () => {
            harness = setup({ updateInterval: 'often' });

            await expect(harness.controller.onIntervalUpdate()).rejects.toThrow(
                ConfigError,
            );
            expect(vi.getTimerCount()).toBe(0);
        });

        it.each(['', '0', '-5', '0.001', '0.5'])(
            'polls every second and warns for an interval of %j seconds',
            async (updateInterval) => {
                harness = setup({ updateInterval });

                await harness.controller.onIntervalUpdate();
                await vi.advanceTimersByTimeAsync(999);
                expect(harness.node.send).not.toHaveBeenCalled();
                await vi.advanceTimersByTimeAsync(1);

                expect(harness.node.send).toHaveBeenCalledTimes(1);
                expect(harness.node.warn).toHaveBeenCalledWith(
                    'poll-state.error.interval_too_short',
                );
            },
        );

        it('does not warn for an interval of 1 second', async () => {
            harness = setup({ updateInterval: '1' });

            await harness.controller.onIntervalUpdate();

            expect(harness.node.warn).not.toHaveBeenCalled();
        });

        it('polls every second when a JSONata interval changes to 0', async () => {
            harness = setup({
                updateInterval: `$number($entities('${INTERVAL_ENTITY_ID}').state)`,
                updateIntervalType: TypedInputTypes.JSONata,
            });
            await harness.start();
            expect(harness.node.warn).not.toHaveBeenCalled();

            harness.states[INTERVAL_ENTITY_ID] = entity(
                INTERVAL_ENTITY_ID,
                '0',
            );
            await harness.emit(
                `${HA_EVENTS}:${HaEvent.StateChanged}:${INTERVAL_ENTITY_ID}`,
                CHANGE,
            );
            await vi.advanceTimersByTimeAsync(3_000);

            expect(harness.node.warn).toHaveBeenCalledTimes(1);
            expect(harness.node.send).toHaveBeenCalledTimes(3);
            expect(vi.getTimerCount()).toBe(1);
        });

        it('reports an error from a poll and keeps polling', async () => {
            await harness.controller.onIntervalUpdate();
            delete harness.states[ENTITY_ID];

            await vi.advanceTimersByTimeAsync(10_000);

            expect(harness.node.error).toHaveBeenCalledWith(
                expect.any(ConfigError),
            );
            expect(harness.status.setError).toHaveBeenCalled();

            harness.states[ENTITY_ID] = entity(ENTITY_ID, 'off');
            await vi.advanceTimersByTimeAsync(10_000);

            expect(harness.node.send).toHaveBeenCalledTimes(1);
        });

        it('stops polling when the node closes', async () => {
            await harness.controller.onIntervalUpdate();
            await vi.advanceTimersByTimeAsync(10_000);

            await harness.close();
            await vi.advanceTimersByTimeAsync(60_000);

            expect(harness.node.send).toHaveBeenCalledTimes(1);
            expect(vi.getTimerCount()).toBe(0);
        });
    });

    describe('startListeners', () => {
        it('starts polling straight away when Home Assistant is running', async () => {
            await harness.start();

            expect(vi.getTimerCount()).toBe(1);
            expect(harness.node.send).not.toHaveBeenCalled();
        });

        it('waits for Home Assistant before polling', async () => {
            harness = setup({}, { running: false });
            await harness.start();

            expect(vi.getTimerCount()).toBe(0);

            await harness.emit(ClientEvent.Ready);
            await vi.advanceTimersByTimeAsync(10_000);

            expect(harness.node.send).toHaveBeenCalledTimes(1);
        });

        it('reports an interval error at start', async () => {
            harness = setup({ updateInterval: 'often' });

            await harness.start();

            expect(harness.node.error).toHaveBeenCalledWith(
                expect.any(ConfigError),
            );
            expect(harness.status.setError).toHaveBeenCalled();
        });

        it('sends the state at start when output initially is on', async () => {
            harness = setup({ outputInitially: true });

            await harness.start();

            expect(harness.node.send).toHaveBeenCalledTimes(1);
        });

        it('sends the state once connected when Home Assistant is not running at start', async () => {
            harness = setup({ outputInitially: true }, { running: false });
            await harness.start();

            expect(harness.node.send).not.toHaveBeenCalled();

            await harness.emit(ClientEvent.InitialConnectionReady);

            expect(harness.node.send).toHaveBeenCalledTimes(1);
        });

        it('reports an initial poll error for an entity that does not exist', async () => {
            harness = setup({
                entityId: 'binary_sensor.garage_door',
                outputInitially: true,
            });

            await harness.start();

            expect(harness.node.send).not.toHaveBeenCalled();
            expect(harness.node.error).toHaveBeenCalledWith(
                expect.any(ConfigError),
            );
        });

        it('sends the state when it changes when output on changed is on', async () => {
            harness = setup({ outputOnChanged: true });
            await harness.start();

            harness.states[ENTITY_ID] = entity(ENTITY_ID, 'off');
            await harness.emit(STATE_CHANGED, CHANGE);

            expect(sent(harness.node)).toEqual([
                [{ payload: 'off', topic: ENTITY_ID }, null],
            ]);
        });

        it('does not send when the state changes and output on changed is off', async () => {
            await harness.start();

            await harness.emit(STATE_CHANGED, CHANGE);

            expect(harness.node.send).not.toHaveBeenCalled();
        });

        it('stops listening for changes when the node closes', async () => {
            harness = setup({ outputOnChanged: true });
            await harness.start();

            await harness.close();
            await harness.emit(STATE_CHANGED, CHANGE);

            expect(harness.node.send).not.toHaveBeenCalled();
        });
    });
});
