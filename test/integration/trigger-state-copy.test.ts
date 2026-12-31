/**
 * A trigger: state node and the events: state node made from it are given the
 * same state changes, and have to send the same messages.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import { copyAsEventsState } from '../../packages/migrations/src/triggerStateCopy';
import { createControllerDependencies } from '../../src/common/controllers/helpers';
import ComparatorService from '../../src/common/services/ComparatorService';
import Status from '../../src/common/status/Status';
import TransformState, { TransformType } from '../../src/common/TransformState';
import WatchedEntities from '../../src/common/watchedEntities/WatchedEntities';
import HomeAssistant from '../../src/homeAssistant/HomeAssistant';
import EventsStateController from '../../src/nodes/events-state/EventsStateController';
import type { Constraint } from '../../src/nodes/trigger-state/const';
import TriggerStateController from '../../src/nodes/trigger-state/TriggerStateController';
import type { HassStateChangedEvent } from '../../src/types/home-assistant';
import {
    entity,
    fakeExposedNode,
    FakeNode,
} from '../helpers/controllerTestUtils';
import {
    HA_BOOLEANS,
    setupOutputPropertiesRed,
} from '../helpers/outputPropertiesHarness';

const entities = {
    entity: ['sensor.watched'],
    substring: [],
    regex: [],
};

const constraint = (overrides: Record<string, unknown>) =>
    ({
        targetType: 'this_entity',
        targetValue: '',
        propertyType: 'current_state',
        propertyValue: 'new_state.state',
        comparatorType: 'is',
        comparatorValueDatatype: 'str',
        comparatorValue: 'on',
        ...overrides,
    }) as Constraint;

const other = entity('sensor.other', '12', { mode: 'eco' });

function homeAssistant() {
    const ha = mockDeep<HomeAssistant>({ isHomeAssistantRunning: true });
    ha.websocket.getState.mockReturnValue(other as never);
    return ha;
}

const stateChanged = (from: string, to: string, level = 1) =>
    ({
        event_type: 'state_changed',
        entity_id: 'sensor.watched',
        event: {
            entity_id: 'sensor.watched',
            old_state: entity('sensor.watched', from, { level: 0 }),
            new_state: entity('sensor.watched', to, { level }),
        },
    }) as unknown as HassStateChangedEvent;

const events = [
    stateChanged('off', 'on'),
    stateChanged('on', 'on', 9),
    stateChanged('on', 'off'),
    stateChanged('4', '7'),
    stateChanged('7', 'unavailable'),
];

async function triggerStateSends(settings: Record<string, any>) {
    const node = new FakeNode({ ...settings, customOutputs: [] });
    const ha = homeAssistant();
    const deps = createControllerDependencies(node as any, ha);
    const transformState = new TransformState(HA_BOOLEANS);
    const controller = new TriggerStateController({
        node: node as any,
        exposedNode: fakeExposedNode(mock<Status>()),
        comparatorService: new ComparatorService({
            nodeRedContextService: deps.nodeRedContextService,
            homeAssistant: ha,
            jsonataService: deps.jsonataService,
            transformState,
        }),
        entities: new WatchedEntities(entities),
        transformState,
        ...deps,
    });
    for (const event of events) await controller.onEntityStateChanged(event);

    return node.send.mock.calls.map(([outputs]) => {
        const port = outputs[0] ? 0 : 1;
        // the fail output's list of failures has no counterpart
        const msg = { ...outputs[port] };
        delete msg.failedComparators;
        return { port, msg };
    });
}

async function eventsStateSends(settings: Record<string, any>) {
    const { node: config } = copyAsEventsState(settings as any);
    const node = new FakeNode(config);
    const controller = new EventsStateController({
        node: node as any,
        exposedNode: fakeExposedNode(mock<Status>()),
        haBooleans: HA_BOOLEANS,
        ...createControllerDependencies(node as any, homeAssistant()),
    });
    for (const event of events) await controller.onHaEventsStateChanged(event);

    return node.send.mock.calls.map(([outputs]) => {
        const port = outputs[0] ? 0 : 1;
        return { port, msg: outputs[port] };
    });
}

describe('an events: state node made from a trigger: state node', () => {
    beforeAll(setupOutputPropertiesRed);

    it.each<[string, TransformType, Record<string, unknown>[]]>([
        ['no constraints', TransformType.String, []],
        ['is', TransformType.String, [{}]],
        ['is not', TransformType.String, [{ comparatorType: 'is_not' }]],
        [
            'a list',
            TransformType.String,
            [{ comparatorType: 'includes', comparatorValue: 'off, 7' }],
        ],
        [
            'a number cast',
            TransformType.Number,
            [
                {
                    comparatorType: '>',
                    comparatorValueDatatype: 'num',
                    comparatorValue: '5',
                },
            ],
        ],
        [
            'Home Assistant boolean',
            TransformType.String,
            [
                {
                    comparatorType: 'includes',
                    comparatorValueDatatype: 'habool',
                },
            ],
        ],
        [
            'a regex',
            TransformType.String,
            [{ comparatorValueDatatype: 're', comparatorValue: '^o' }],
        ],
        [
            'the previous state',
            TransformType.String,
            [
                {
                    propertyType: 'previous_state',
                    propertyValue: 'old_state.state',
                },
            ],
        ],
        [
            'an attribute against another property',
            TransformType.String,
            [
                {
                    propertyType: 'property',
                    propertyValue: 'new_state.attributes.level',
                    comparatorValueDatatype: 'entity',
                    comparatorValue: 'attributes.level',
                },
            ],
        ],
        [
            'another entity',
            TransformType.String,
            [
                {
                    targetType: 'entity_id',
                    targetValue: 'sensor.other',
                    comparatorValue: '12',
                },
                {
                    targetType: 'entity_id',
                    targetValue: 'sensor.other',
                    propertyType: 'property',
                    propertyValue: 'attributes.mode',
                    comparatorValue: 'eco',
                },
            ],
        ],
        [
            'a list of numbers',
            TransformType.String,
            [
                {
                    comparatorType: 'includes',
                    comparatorValueDatatype: 'num',
                    comparatorValue: '4, 7',
                },
            ],
        ],
        [
            'a list of numbers a number is not in',
            TransformType.Number,
            [
                {
                    comparatorType: 'does_not_include',
                    comparatorValueDatatype: 'num',
                    comparatorValue: '4, 7',
                },
            ],
        ],
        [
            'a number with a unit',
            TransformType.Number,
            [{ comparatorValueDatatype: 'num', comparatorValue: '7px' }],
        ],
        [
            'an empty regex',
            TransformType.String,
            [{ comparatorValueDatatype: 're', comparatorValue: '' }],
        ],
        [
            'an env value, which was text',
            TransformType.String,
            [{ comparatorValueDatatype: 'env', comparatorValue: 'on' }],
        ],
        [
            'JSONata',
            TransformType.String,
            [
                {
                    comparatorType: 'jsonata',
                    comparatorValueDatatype: 'jsonata',
                    comparatorValue: '$entity().state = "on"',
                },
            ],
        ],
    ])('sends what it sent: %s', async (_, stateType, rows) => {
        const settings = {
            name: 'node',
            server: 'server',
            exposeAsEntityConfig: '',
            entities,
            constraints: rows.map(constraint),
            customOutputs: [],
            outputInitially: false,
            stateType,
            enableInput: false,
            debugEnabled: false,
        };

        const before = await triggerStateSends(settings);

        expect(before).toHaveLength(events.length);
        expect(await eventsStateSends(settings)).toEqual(before);
    });
});
