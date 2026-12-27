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

import { ConditionGroup } from '../../../../src/common/conditions/types';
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

    it('ignores a change that keeps the same state', async () => {
        const { controller, node } = createTestContext();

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
