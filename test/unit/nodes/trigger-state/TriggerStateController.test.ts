import { beforeAll, describe, expect, it } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import { IdSelectorType } from '../../../../src/common/const';
import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import ComparatorService from '../../../../src/common/services/ComparatorService';
import Status from '../../../../src/common/status/Status';
import TransformState, {
    TransformType,
} from '../../../../src/common/TransformState';
import { ComparatorType, TypedInputTypes } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import {
    TriggerStateNode,
    TriggerStateProperties,
} from '../../../../src/nodes/trigger-state';
import {
    ComparatorPropertyType,
    Constraint,
    CustomOutput,
    MessageType,
    PropertyType,
    TargetType,
} from '../../../../src/nodes/trigger-state/const';
import TriggerStateController from '../../../../src/nodes/trigger-state/TriggerStateController';
import { HassStateChangedEvent } from '../../../../src/types/home-assistant';
import { entity, FakeNode } from '../../../helpers/controllerTestUtils';
import { setupOutputPropertiesRed } from '../../../helpers/outputPropertiesHarness';

const stateIsOn: Constraint = {
    targetType: TargetType.ThisEntity,
    targetValue: '',
    propertyType: PropertyType.CurrentState,
    propertyValue: 'new_state.state',
    comparatorType: ComparatorType.Is,
    comparatorValueDatatype: TypedInputTypes.String,
    comparatorValue: 'on',
};

function jsonataPayloadOutput(expression: string): CustomOutput {
    return {
        messageType: MessageType.Payload,
        messageValue: expression,
        messageValueType: TypedInputTypes.JSONata,
        comparatorPropertyType: ComparatorPropertyType.Always,
        comparatorPropertyValue: '',
        comparatorType: ComparatorType.Is,
        comparatorValue: '',
        comparatorValueDataType: TypedInputTypes.String,
    };
}

function createTestContext(overrides: Partial<TriggerStateProperties> = {}) {
    const config: TriggerStateProperties = {
        id: 'trigger-state',
        type: 'trigger-state',
        name: 'Trigger state',
        z: 'flow',
        version: 5,
        server: 'server',
        debugEnabled: false,
        entities: {
            [IdSelectorType.Entity]: ['binary_sensor.a', 'binary_sensor.b'],
            [IdSelectorType.Substring]: [],
            [IdSelectorType.Regex]: [],
        },
        constraints: [stateIsOn],
        customOutputs: [
            jsonataPayloadOutput(
                '"custom " & $outputData("eventData").event.new_state.state',
            ),
        ],
        outputInitially: false,
        stateType: TransformType.String,
        enableInput: false,
        exposeAsEntityConfig: '',
        ...overrides,
    } as TriggerStateProperties;
    const node = new FakeNode(config);
    const homeAssistant = mockDeep<HomeAssistant>({
        isHomeAssistantRunning: true,
    });
    const deps = createControllerDependencies(
        node as unknown as TriggerStateNode,
        homeAssistant,
    );
    const transformState = new TransformState(['on', 'true']);
    const comparatorService = new ComparatorService({
        nodeRedContextService: deps.nodeRedContextService,
        homeAssistant,
        jsonataService: deps.jsonataService,
        transformState,
    });
    const status = mock<Status>();
    const controller = new TriggerStateController({
        node: node as unknown as TriggerStateNode,
        status,
        comparatorService,
        transformState,
        ...deps,
    });

    return { controller, node, status };
}

function stateChanged(
    from: string,
    to: string,
    entityId = 'binary_sensor.a',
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

// [entity, output index the message went to, payload]
function sent(node: FakeNode) {
    return node.send.mock.calls.map(([outputs]) => {
        const index = outputs.findIndex((msg: unknown) => msg !== null);
        return [outputs[index].topic, index, outputs[index].payload];
    });
}

describe('TriggerStateController event order', () => {
    beforeAll(() => {
        setupOutputPropertiesRed();
    });

    it('sends changes for the same entity in arrival order, even when the first needs more async work', async () => {
        const { controller, node, status } = createTestContext();

        await Promise.all([
            controller.onEntityStateChanged(stateChanged('off', 'on')),
            controller.onEntityStateChanged(stateChanged('on', 'off')),
        ]);

        expect(sent(node)).toEqual([
            ['binary_sensor.a', 0, 'on'],
            ['binary_sensor.a', 1, 'off'],
        ]);
        expect(node.send.mock.calls[0][0][2]).toEqual({
            payload: 'custom on',
        });
        expect(status.setSuccess).toHaveBeenCalledWith('on');
        expect(status.setFailed).toHaveBeenCalledWith('off');
        expect(status.setFailed.mock.invocationCallOrder[0]).toBeGreaterThan(
            status.setSuccess.mock.invocationCallOrder[0],
        );
    });

    it("doesn't hold up changes for one entity behind another entity's", async () => {
        const { controller, node } = createTestContext();

        await Promise.all([
            controller.onEntityStateChanged(stateChanged('off', 'on')),
            controller.onEntityStateChanged(
                stateChanged('on', 'off', 'binary_sensor.b'),
            ),
        ]);

        expect(sent(node)).toEqual([
            ['binary_sensor.b', 1, 'off'],
            ['binary_sensor.a', 0, 'on'],
        ]);
    });

    it("rejects with a failing event's error and still handles the entity's later events", async () => {
        const { controller, node, status } = createTestContext({
            customOutputs: [jsonataPayloadOutput('$notAFunction(')],
        });

        const failing = controller.onEntityStateChanged(
            stateChanged('off', 'on'),
        );
        const next = controller.onEntityStateChanged(stateChanged('on', 'off'));

        await expect(failing).rejects.toThrow();
        await expect(next).resolves.toBeUndefined();
        expect(sent(node)).toEqual([['binary_sensor.a', 1, 'off']]);
        expect(status.setFailed).toHaveBeenCalledWith('off');
    });
});
