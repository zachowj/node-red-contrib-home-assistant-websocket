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

import { IdSelectorType } from '../../../../src/common/const';
import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import ComparatorService from '../../../../src/common/services/ComparatorService';
import Status from '../../../../src/common/status/Status';
import TransformState, {
    TransformType,
} from '../../../../src/common/TransformState';
import { TimeUnit, TypedInputTypes } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import {
    EventsStateNode,
    EventsStateNodeProperties,
} from '../../../../src/nodes/events-state';
import EventsStateController from '../../../../src/nodes/events-state/EventsStateController';
import { HassStateChangedEvent } from '../../../../src/types/home-assistant';
import { entity, FakeNode } from '../../../helpers/controllerTestUtils';
import { setupOutputPropertiesRed } from '../../../helpers/outputPropertiesHarness';

function createTestContext(overrides: Partial<EventsStateNodeProperties> = {}) {
    const config: EventsStateNodeProperties = {
        id: 'events-state',
        type: 'server-state-changed',
        name: 'Events state',
        z: 'flow',
        version: 6,
        exposeAsEntityConfig: '',
        outputInitially: false,
        stateType: TransformType.String,
        entities: {
            [IdSelectorType.Entity]: ['binary_sensor.test'],
            [IdSelectorType.Substring]: [],
            [IdSelectorType.Regex]: [],
        },
        ifState: 'off',
        ifStateType: TypedInputTypes.String,
        ifStateOperator: 'is',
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
    const transformState = new TransformState(['on', 'true']);
    const comparatorService = new ComparatorService({
        nodeRedContextService: deps.nodeRedContextService,
        homeAssistant,
        jsonataService: deps.jsonataService,
        transformState,
    });
    const controller = new EventsStateController({
        node: node as unknown as EventsStateNode,
        status: mock<Status>(),
        comparatorService,
        transformState,
        ...deps,
    });

    return { controller, node };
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
