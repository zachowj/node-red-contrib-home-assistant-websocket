import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import {
    Condition,
    ConditionGroup,
} from '../../../../src/common/conditions/types';
import { IdSelectorType } from '../../../../src/common/const';
import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import Status from '../../../../src/common/status/Status';
import { TimeUnit, TypedInputTypes } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import {
    EventsStateNode,
    EventsStateNodeProperties,
} from '../../../../src/nodes/events-state';
import EventsStateController from '../../../../src/nodes/events-state/EventsStateController';
import { HassStateChangedEvent } from '../../../../src/types/home-assistant';
import {
    entity,
    fakeExposedNode,
    FakeNode,
} from '../../../helpers/controllerTestUtils';
import { setupOutputPropertiesRed } from '../../../helpers/outputPropertiesHarness';

const stateIs = (value: string): ConditionGroup => ({
    condition: 'and',
    conditions: [
        {
            condition: 'trigger_entity',
            state: 'new',
            property: 'state',
            operator: 'is',
            values: [{ value, valueType: 'str' }],
        },
    ],
});

function createTestContext(overrides: Partial<EventsStateNodeProperties> = {}) {
    const config: EventsStateNodeProperties = {
        id: 'events-state',
        type: 'server-state-changed',
        name: 'Events state',
        z: 'flow',
        version: 7,
        exposeAsEntityConfig: '',
        outputInitially: false,
        entities: {
            [IdSelectorType.Entity]: ['binary_sensor.test'],
            [IdSelectorType.Substring]: [],
            [IdSelectorType.Regex]: [],
        },
        conditions: stateIs('off'),
        outputOnlyOnStateChange: true,
        for: '4',
        forType: TypedInputTypes.Number,
        forUnits: TimeUnit.Seconds,
        ignorePrevStateNull: false,
        ignorePrevStateUnknown: false,
        ignorePrevStateUnavailable: false,
        ignoreCurrentStateUnknown: false,
        ignoreCurrentStateUnavailable: false,
        outputProperties: [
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
        ],
        ...overrides,
    };
    const node = new FakeNode(config);
    const homeAssistant = mockDeep<HomeAssistant>({
        isHomeAssistantRunning: true,
    });
    const deps = createControllerDependencies(
        node as unknown as EventsStateNode,
        homeAssistant,
    );
    const status = mock<Status>();
    const controller = new EventsStateController({
        node: node as unknown as EventsStateNode,
        exposedNode: fakeExposedNode(status),
        haBooleans: ['on', 'true'],
        ...deps,
    });

    return { controller, node, status, homeAssistant };
}

function stateChanged(
    from: string,
    to: string,
    entityId = 'binary_sensor.test',
): HassStateChangedEvent {
    return {
        event_type: 'state_changed',
        entity_id: entityId,
        event: {
            entity_id: entityId,
            old_state: entity(entityId, from),
            new_state: entity(entityId, to),
        },
    } as unknown as HassStateChangedEvent;
}

const onMatchOutput = (payload: string, topic = 'binary_sensor.test') => [
    [{ payload, topic }, null],
];
const onNoMatchOutput = (payload: string, topic = 'binary_sensor.test') => [
    [null, { payload, topic }],
];

describe('EventsStateController "for" timer', () => {
    beforeAll(() => {
        setupOutputPropertiesRed();
    });

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('keeps the timer of a matching state that arrives in the same tick as a non-matching one', async () => {
        const { controller, node } = createTestContext();

        controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(0);

        expect(node.send.mock.calls).toEqual([onNoMatchOutput('on')]);

        await vi.advanceTimersByTimeAsync(4000);

        expect(node.send.mock.calls).toEqual([
            onNoMatchOutput('on'),
            onMatchOutput('off'),
        ]);
    });

    it('outputs the matching state when the changes arrive a macrotask apart', async () => {
        const { controller, node } = createTestContext();

        controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        await vi.advanceTimersByTimeAsync(0);
        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(4000);

        expect(node.send.mock.calls).toEqual([
            onNoMatchOutput('on'),
            onMatchOutput('off'),
        ]);
    });

    it('cancels the timer when a non-matching state arrives in the same tick', async () => {
        const { controller, node } = createTestContext();

        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send.mock.calls).toEqual([onNoMatchOutput('on')]);
    });

    it('outputs once, a full duration after the last change into the matching state', async () => {
        const { controller, node } = createTestContext();

        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(2000);
        controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(3999);

        expect(node.send.mock.calls).toEqual([
            onNoMatchOutput('on'),
            onNoMatchOutput('on'),
        ]);

        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send.mock.calls).toEqual([
            onNoMatchOutput('on'),
            onNoMatchOutput('on'),
            onMatchOutput('off'),
        ]);
    });

    it('keeps a separate timer for each entity', async () => {
        const { controller, node } = createTestContext({
            entities: {
                [IdSelectorType.Entity]: [],
                [IdSelectorType.Substring]: ['binary_sensor.'],
                [IdSelectorType.Regex]: [],
            },
        });

        controller.onHaEventsStateChanged(
            stateChanged('on', 'off', 'binary_sensor.a'),
        );
        controller.onHaEventsStateChanged(
            stateChanged('on', 'off', 'binary_sensor.b'),
        );
        controller.onHaEventsStateChanged(
            stateChanged('off', 'on', 'binary_sensor.b'),
        );
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send.mock.calls).toEqual([
            onNoMatchOutput('on', 'binary_sensor.b'),
            onMatchOutput('off', 'binary_sensor.a'),
        ]);
    });

    it('sends the timed output before a change that arrives as the timer ends', async () => {
        const { controller, node } = createTestContext({
            outputProperties: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '$entity().state',
                    valueType: 'jsonata',
                },
                {
                    property: 'topic',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'triggerId',
                },
            ],
        });

        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(0);
        vi.advanceTimersByTime(4000);
        controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        await vi.advanceTimersByTimeAsync(0);

        expect(node.send.mock.calls).toEqual([
            onMatchOutput('off'),
            onNoMatchOutput('on'),
        ]);
    });

    it('does not output when the state stops matching just before the timer ends', async () => {
        const { controller, node } = createTestContext();

        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(0);
        vi.advanceTimersByTime(3999);
        controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        vi.advanceTimersByTime(1);
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send.mock.calls).toEqual([onNoMatchOutput('on')]);
    });

    it('does not output after the node closes while a timer is running', async () => {
        const { controller, node } = createTestContext();

        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(0);
        node.emit('close', false, vi.fn());
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send).not.toHaveBeenCalled();
    });

    it('does not output after the node closes while a timed output is queued', async () => {
        const { controller, node } = createTestContext();

        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(0);
        vi.advanceTimersByTime(4000);
        node.emit('close', false, vi.fn());
        await vi.advanceTimersByTimeAsync(0);

        expect(node.send).not.toHaveBeenCalled();
    });

    it('ignores a change that keeps the same state when there are no conditions', async () => {
        const { controller, node } = createTestContext({
            conditions: { condition: 'and', conditions: [] },
        });

        controller.onHaEventsStateChanged(stateChanged('off', 'off'));
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send).not.toHaveBeenCalled();
    });

    it('does not start a timer for the states sent on connect', async () => {
        const { controller, node } = createTestContext();

        controller.onHaEventsStateChanged(stateChanged('off', 'off'), true);
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send).not.toHaveBeenCalled();
    });

    it('outputs immediately when no timer is set', async () => {
        const { controller, node } = createTestContext({ for: '' });

        controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(0);

        expect(node.send.mock.calls).toEqual([
            onNoMatchOutput('on'),
            onMatchOutput('off'),
        ]);
    });

    it('keeps processing an entity after one of its events fails', async () => {
        const { controller, node } = createTestContext({
            for: 'not a number',
        });

        await expect(
            controller.onHaEventsStateChanged(stateChanged('off', 'on')),
        ).rejects.toThrow();

        node.config.for = '4';
        controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await vi.advanceTimersByTimeAsync(4000);

        expect(node.send.mock.calls).toEqual([onMatchOutput('off')]);
    });
});

describe('EventsStateController conditions', () => {
    beforeAll(() => {
        setupOutputPropertiesRed();
    });

    const noTimer = { for: '0' };

    it('sends a passing change to the first output', async () => {
        const { controller, node, status } = createTestContext(noTimer);

        await controller.onHaEventsStateChanged(stateChanged('on', 'off'));

        expect(node.send.mock.calls).toEqual([onMatchOutput('off')]);
        expect(status.setSuccess).toHaveBeenCalledWith('off');
    });

    it('sends a failing change to the second output', async () => {
        const { controller, node, status } = createTestContext(noTimer);

        await controller.onHaEventsStateChanged(stateChanged('off', 'on'));

        expect(node.send.mock.calls).toEqual([onNoMatchOutput('on')]);
        expect(status.setFailed).toHaveBeenCalledWith('on');
    });

    it('passes every change when there are no conditions', async () => {
        const { controller, node } = createTestContext({
            ...noTimer,
            conditions: { condition: 'and', conditions: [] },
        });

        await controller.onHaEventsStateChanged(stateChanged('off', 'on'));

        expect(node.send.mock.calls).toEqual([onMatchOutput('on')]);
    });

    it('tests another entity', async () => {
        const { controller, node, homeAssistant } = createTestContext({
            ...noTimer,
            conditions: {
                condition: 'and',
                conditions: [
                    {
                        condition: 'entity',
                        entity: 'person.a',
                        property: 'state',
                        operator: 'is',
                        values: [{ value: 'home', valueType: 'str' }],
                    },
                ],
            },
        });
        homeAssistant.websocket.getState.mockReturnValue(
            entity('person.a', 'home') as any,
        );

        await controller.onHaEventsStateChanged(stateChanged('off', 'on'));

        expect(homeAssistant.websocket.getState).toHaveBeenCalledWith(
            'person.a',
        );
        expect(node.send.mock.calls).toEqual([onMatchOutput('on')]);
    });

    it('rejects and sends nothing when a condition errors', async () => {
        const { controller, node } = createTestContext({
            ...noTimer,
            conditions: {
                condition: 'and',
                conditions: [
                    {
                        condition: 'trigger_entity',
                        state: 'new',
                        property: 'state',
                        operator: 'regex',
                        values: [{ value: '(', valueType: 'str' }],
                    },
                ],
            },
        });

        await expect(
            controller.onHaEventsStateChanged(stateChanged('off', 'on')),
        ).rejects.toThrow();

        expect(node.send).not.toHaveBeenCalled();
    });

    it('compares raw states for "output only on state change"', async () => {
        // Both states cast to the same number
        const { controller, node } = createTestContext({
            ...noTimer,
            conditions: {
                condition: 'and',
                conditions: [
                    {
                        condition: 'trigger_entity',
                        state: 'new',
                        property: 'state',
                        cast: 'number',
                        operator: 'is',
                        values: [{ value: '1', valueType: 'num' }],
                    },
                ],
            },
        });

        await controller.onHaEventsStateChanged(stateChanged('1', '1.0'));

        expect(node.send.mock.calls).toEqual([onMatchOutput('1.0')]);
    });

    it('compares raw states before starting the "for" timer', async () => {
        vi.useFakeTimers();
        try {
            const { controller, node } = createTestContext({
                outputOnlyOnStateChange: false,
                conditions: { condition: 'and', conditions: [] },
            });

            await controller.onHaEventsStateChanged(stateChanged('on', 'on'));
            await vi.advanceTimersByTimeAsync(10_000);
            expect(node.send).not.toHaveBeenCalled();

            await controller.onHaEventsStateChanged(stateChanged('1', '1.0'));
            await vi.advanceTimersByTimeAsync(4000);
            expect(node.send.mock.calls).toEqual([onMatchOutput('1.0')]);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('EventsStateController "for" timer with conditions', () => {
    const LIGHT = 'light.test';
    const FOR = 4000;

    const all = (...conditions: Condition[]): ConditionGroup => ({
        condition: 'and',
        conditions,
    });
    const isBright: Condition = {
        condition: 'trigger_entity',
        state: 'new',
        property: 'attributes.brightness',
        operator: 'gt',
        values: [{ value: '100', valueType: 'num' }],
    };
    const isHome: Condition = {
        condition: 'entity',
        entity: 'person.a',
        property: 'state',
        operator: 'is',
        values: [{ value: 'home', valueType: 'str' }],
    };

    type LightState = [state: string, brightness?: number];
    const lightChanged = (from: LightState, to: LightState) => {
        const light = ([state, brightness]: LightState) =>
            entity(LIGHT, state, { brightness });
        return {
            event_type: 'state_changed',
            entity_id: LIGHT,
            event: {
                entity_id: LIGHT,
                old_state: light(from),
                new_state: light(to),
            },
        } as unknown as HassStateChangedEvent;
    };
    // The payload is the brightness, to tell which event a message is from
    const createLightContext = (
        overrides: Partial<EventsStateNodeProperties> = {},
    ) =>
        createTestContext({
            conditions: all(isBright),
            outputProperties: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: 'new_state.attributes.brightness',
                    valueType: 'eventData',
                },
            ],
            ...overrides,
        });
    const sent = (node: FakeNode) =>
        node.send.mock.calls.map(([[pass, fail]]) =>
            pass
                ? ['pass', pass.payload.new_state.attributes.brightness]
                : ['fail', fail.payload.new_state.attributes.brightness],
        );

    beforeAll(() => {
        setupOutputPropertiesRed();
    });

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('cancels the timer when only an attribute changes and fails', async () => {
        const { controller, node } = createLightContext();

        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 150]),
        );
        await vi.advanceTimersByTimeAsync(1000);
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 150], ['on', 10]),
        );
        expect(sent(node)).toEqual([['fail', 10]]);

        await vi.advanceTimersByTimeAsync(FOR * 2);
        expect(sent(node)).toEqual([['fail', 10]]);
    });

    it.each([true, false])(
        'starts a timer when only an attribute changes and passes (output only on state change: %s)',
        async (outputOnlyOnStateChange) => {
            const { controller, node } = createLightContext({
                outputOnlyOnStateChange,
            });

            await controller.onHaEventsStateChanged(
                lightChanged(['on', 10], ['on', 150]),
            );
            await vi.advanceTimersByTimeAsync(FOR - 1);
            expect(sent(node)).toEqual([]);

            await vi.advanceTimersByTimeAsync(1);
            expect(sent(node)).toEqual([['pass', 150]]);
        },
    );

    it('neither restarts the timer nor sends again while the conditions pass', async () => {
        const { controller, node } = createLightContext();

        await controller.onHaEventsStateChanged(
            lightChanged(['on', 10], ['on', 150]),
        );
        await vi.advanceTimersByTimeAsync(3000);
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 150], ['on', 160]),
        );
        await vi.advanceTimersByTimeAsync(1000);
        expect(sent(node)).toEqual([['pass', 150]]);

        await controller.onHaEventsStateChanged(
            lightChanged(['on', 160], ['on', 170]),
        );
        await vi.advanceTimersByTimeAsync(FOR * 2);
        expect(sent(node)).toEqual([['pass', 150]]);
    });

    it('can start again once the conditions have failed', async () => {
        const { controller, node } = createLightContext();

        await controller.onHaEventsStateChanged(
            lightChanged(['on', 10], ['on', 150]),
        );
        await vi.advanceTimersByTimeAsync(FOR);
        // Fails with no timer running, so nothing is sent
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 150], ['on', 20]),
        );
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 20], ['on', 180]),
        );
        await vi.advanceTimersByTimeAsync(FOR);

        expect(sent(node)).toEqual([
            ['pass', 150],
            ['pass', 180],
        ]);
    });

    it('sends a failing change with no timer running only when the state changed', async () => {
        const { controller, node } = createLightContext({
            outputOnlyOnStateChange: false,
        });

        await controller.onHaEventsStateChanged(
            lightChanged(['on', 10], ['on', 20]),
        );
        expect(sent(node)).toEqual([]);

        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 30]),
        );
        expect(sent(node)).toEqual([['fail', 30]]);
    });

    it.each<[string, Condition, LightState]>([
        [
            'previous state is off',
            {
                condition: 'trigger_entity',
                state: 'old',
                property: 'state',
                operator: 'is',
                values: [{ value: 'off', valueType: 'str' }],
            },
            ['off'],
        ],
        [
            'current state equals previous state',
            {
                condition: 'trigger_entity',
                state: 'new',
                property: 'state',
                operator: 'is',
                values: [{ value: 'state', valueType: 'prevEntity' }],
            },
            ['on', 10],
        ],
    ])(
        'judges "%s" against the event that started the timer',
        async (_name, condition, from) => {
            const { controller, node } = createLightContext({
                conditions: all(condition),
            });

            await controller.onHaEventsStateChanged(
                lightChanged(from, ['on', 150]),
            );
            await controller.onHaEventsStateChanged(
                lightChanged(['on', 150], ['on', 160]),
            );
            await vi.advanceTimersByTimeAsync(FOR);

            expect(sent(node)).toEqual([['pass', 150]]);
        },
    );

    it('checks the conditions again when the timer ends', async () => {
        const { controller, node, homeAssistant } = createLightContext({
            conditions: all(isBright, isHome),
        });
        const setPerson = (state: string) =>
            homeAssistant.websocket.getState.mockReturnValue(
                entity('person.a', state) as any,
            );

        setPerson('home');
        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 150]),
        );
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 150], ['on', 160]),
        );
        setPerson('away');
        await vi.advanceTimersByTimeAsync(FOR);
        expect(sent(node)).toEqual([['fail', 150]]);

        setPerson('home');
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 160], ['on', 170]),
        );
        await vi.advanceTimersByTimeAsync(FOR);
        expect(sent(node)).toEqual([
            ['fail', 150],
            ['pass', 170],
        ]);
    });

    it('uses the latest state it did not ignore when the timer ends', async () => {
        const { controller, node, homeAssistant } = createLightContext({
            ignoreCurrentStateUnavailable: true,
            // Passes at the end only for the latest brightness
            conditions: all(isBright, {
                condition: 'entity',
                entity: 'number.limit',
                property: 'state',
                cast: 'number',
                operator: 'lt',
                values: [
                    { value: 'attributes.brightness', valueType: 'entity' },
                ],
            }),
        });
        const setLimit = (state: string) =>
            homeAssistant.websocket.getState.mockReturnValue(
                entity('number.limit', state) as any,
            );

        setLimit('120');
        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 150]),
        );
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 150], ['on', 200]),
        );
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 200], ['unavailable']),
        );
        setLimit('180');
        await vi.advanceTimersByTimeAsync(FOR);

        expect(sent(node)).toEqual([['pass', 150]]);
    });

    it('reports an error in the check when the timer ends, and can start again', async () => {
        const { controller, node, status, homeAssistant } = createLightContext({
            conditions: all(isBright, isHome),
        });
        const home = entity('person.a', 'home') as any;
        const error = new Error('broken');

        homeAssistant.websocket.getState.mockReturnValue(home);
        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 150]),
        );
        homeAssistant.websocket.getState.mockImplementation(() => {
            throw error;
        });
        await vi.advanceTimersByTimeAsync(FOR);
        expect(node.error).toHaveBeenCalledWith(error);
        expect(status.setFailed).toHaveBeenCalledWith('Error');
        expect(node.send).not.toHaveBeenCalled();

        homeAssistant.websocket.getState.mockReturnValue(home);
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 150], ['on', 160]),
        );
        await vi.advanceTimersByTimeAsync(FOR);
        expect(sent(node)).toEqual([['pass', 160]]);
    });

    it('sends nothing when the node closes during the check at the end', async () => {
        const { controller, node, homeAssistant } = createLightContext({
            conditions: all(isBright, isHome),
        });
        const home = entity('person.a', 'home') as any;

        homeAssistant.websocket.getState.mockReturnValue(home);
        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 150]),
        );
        homeAssistant.websocket.getState.mockImplementation(() => {
            node.emit('close', false, vi.fn());
            return home;
        });
        await vi.advanceTimersByTimeAsync(FOR);

        expect(node.send).not.toHaveBeenCalled();
    });

    it('treats a node whose conditions are all disabled as having none', async () => {
        const { controller, node } = createLightContext({
            conditions: all({ ...isBright, enabled: false }),
        });

        await controller.onHaEventsStateChanged(
            lightChanged(['on', 10], ['on', 150]),
        );
        await vi.advanceTimersByTimeAsync(FOR);
        expect(sent(node)).toEqual([]);

        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 20]),
        );
        await vi.advanceTimersByTimeAsync(FOR);
        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 30]),
        );
        await vi.advanceTimersByTimeAsync(FOR);
        expect(sent(node)).toEqual([
            ['pass', 20],
            ['pass', 30],
        ]);
    });

    it.each(['', '0'])(
        'still ignores a change of attributes only when For is "%s"',
        async (value) => {
            const { controller, node } = createLightContext({ for: value });

            await controller.onHaEventsStateChanged(
                lightChanged(['on', 10], ['on', 150]),
            );
            await vi.advanceTimersByTimeAsync(FOR);

            expect(node.send).not.toHaveBeenCalled();
        },
    );

    it('sends at once and stops the timer when For has become 0', async () => {
        const { controller, node } = createLightContext();

        await controller.onHaEventsStateChanged(
            lightChanged(['off'], ['on', 150]),
        );
        // As a context value or JSONata can
        node.config.for = '0';
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 150], ['dimmed', 160]),
        );
        await vi.advanceTimersByTimeAsync(FOR);
        expect(sent(node)).toEqual([['pass', 160]]);

        await controller.onHaEventsStateChanged(
            lightChanged(['dimmed', 160], ['on', 10]),
        );
        node.config.for = '4';
        await controller.onHaEventsStateChanged(
            lightChanged(['on', 10], ['on', 170]),
        );
        await vi.advanceTimersByTimeAsync(FOR);
        expect(sent(node)).toEqual([
            ['pass', 160],
            ['fail', 10],
            ['pass', 170],
        ]);
    });
});

describe('EventsStateController pre-1.0 "for"', () => {
    beforeAll(() => {
        setupOutputPropertiesRed();
    });

    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const pre1 = (overrides: Partial<EventsStateNodeProperties> = {}) =>
        createTestContext({ pre1For: true, ...overrides });

    it('does not start a timer on a change of attributes only', async () => {
        const { controller, node } = pre1({ outputOnlyOnStateChange: false });

        await controller.onHaEventsStateChanged(stateChanged('off', 'off'));
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send).not.toHaveBeenCalled();
    });

    it('does not cancel the timer on a change of attributes only', async () => {
        const { controller, node } = pre1({
            outputOnlyOnStateChange: false,
            conditions: {
                condition: 'and',
                conditions: [
                    {
                        condition: 'trigger_entity',
                        state: 'new',
                        property: 'attributes.level',
                        operator: 'is_not',
                        values: [{ value: '1', valueType: 'num' }],
                    },
                ],
            },
        });
        const event = (from: string, level: number) => {
            const evt = stateChanged(from, 'off') as any;
            evt.event.new_state.attributes = { level };
            return evt as HassStateChangedEvent;
        };

        await controller.onHaEventsStateChanged(event('on', 0));
        await controller.onHaEventsStateChanged(event('off', 1));
        await vi.advanceTimersByTimeAsync(4000);

        expect(node.send.mock.calls).toEqual([onMatchOutput('off')]);
    });

    it('does not check the conditions again when the timer ends', async () => {
        const { controller, node, homeAssistant } = pre1({
            conditions: {
                condition: 'and',
                conditions: [
                    {
                        condition: 'entity',
                        entity: 'binary_sensor.other',
                        property: 'state',
                        operator: 'is',
                        values: [{ value: 'on', valueType: 'str' }],
                    },
                ],
            },
        });
        const other = (state: string) =>
            homeAssistant.websocket.getState.mockReturnValue(
                entity('binary_sensor.other', state) as any,
            );

        other('on');
        await controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        other('off');
        await vi.advanceTimersByTimeAsync(4000);

        expect(node.send.mock.calls).toEqual([onMatchOutput('on')]);
    });

    it('does not restart the timer while the conditions keep passing', async () => {
        const { controller, node } = pre1({
            conditions: stateIs('on'),
        });

        await controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        await vi.advanceTimersByTimeAsync(3000);
        await controller.onHaEventsStateChanged(stateChanged('idle', 'on'));
        await vi.advanceTimersByTimeAsync(1000);
        await controller.onHaEventsStateChanged(stateChanged('idle', 'on'));
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send.mock.calls).toEqual([onMatchOutput('on')]);
    });

    it('cancels the timer on a change of state that fails', async () => {
        const { controller, node } = pre1();

        await controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await controller.onHaEventsStateChanged(stateChanged('off', 'on'));
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send.mock.calls).toEqual([onNoMatchOutput('on')]);
    });

    it("tests the previous state of the event at hand, not the timer's", async () => {
        const { controller, node } = pre1({
            conditions: {
                condition: 'and',
                conditions: [
                    {
                        condition: 'trigger_entity',
                        state: 'old',
                        property: 'state',
                        operator: 'is',
                        values: [{ value: 'on', valueType: 'str' }],
                    },
                ],
            },
        });

        await controller.onHaEventsStateChanged(stateChanged('on', 'off'));
        await controller.onHaEventsStateChanged(stateChanged('off', 'idle'));
        await vi.advanceTimersByTimeAsync(10_000);

        expect(node.send.mock.calls).toEqual([onNoMatchOutput('idle')]);
    });
});
