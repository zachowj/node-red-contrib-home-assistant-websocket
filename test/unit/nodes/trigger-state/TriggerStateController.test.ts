import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import { IdSelectorType } from '../../../../src/common/const';
import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import ConfigError from '../../../../src/common/errors/ConfigError';
import ComparatorService from '../../../../src/common/services/ComparatorService';
import Status from '../../../../src/common/status/Status';
import TransformState, {
    TransformType,
} from '../../../../src/common/TransformState';
import WatchedEntities from '../../../../src/common/watchedEntities/WatchedEntities';
import { ComparatorType, TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import {
    testingSchema,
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
import {
    entity,
    fakeExposedNode,
    FakeNode,
    sendInput,
} from '../../../helpers/controllerTestUtils';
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
        exposedNode: fakeExposedNode(status),
        comparatorService,
        entities: new WatchedEntities(config.entities),
        transformState,
        ...deps,
    });

    return { controller, homeAssistant, node, status };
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

describe('TriggerStateController constraint target lookup', () => {
    beforeAll(() => {
        setupOutputPropertiesRed();
        vi.mocked(RED._).mockImplementation(
            (key: string, params?: Record<string, unknown>) =>
                params ? `${key}:${JSON.stringify(params)}` : key,
        );
    });

    const otherEntityConstraint = (
        overrides: Partial<Constraint> = {},
    ): Constraint => ({
        targetType: TargetType.EntityId,
        targetValue: 'sensor.missing',
        propertyType: PropertyType.CurrentState,
        propertyValue: 'new_state.state',
        comparatorType: ComparatorType.Is,
        comparatorValueDatatype: TypedInputTypes.String,
        comparatorValue: 'on',
        ...overrides,
    });

    it('rejects with ConfigError when a constraint targets an entity with no state and sends no messages', async () => {
        const { controller, homeAssistant, node } = createTestContext({
            constraints: [otherEntityConstraint()],
            customOutputs: [],
        });
        homeAssistant.websocket.getState.mockReturnValue(undefined);

        await expect(
            controller.onEntityStateChanged(stateChanged('off', 'on')),
        ).rejects.toThrow(ConfigError);

        await expect(
            controller.onEntityStateChanged(stateChanged('off', 'on')),
        ).rejects.toMatchObject({
            name: 'ConfigError',
            message:
                'trigger-state.error.entity_id_not_found:{"entity_id":"sensor.missing"}',
        });
        expect(RED._).toHaveBeenCalledWith(
            'trigger-state.error.entity_id_not_found',
            { entity_id: 'sensor.missing' },
        );
        expect(node.send).not.toHaveBeenCalled();
    });

    it('reports missing constraint entity via testing input with node.error and failed status without unhandled rejection', async () => {
        const { controller, homeAssistant, node, status } = createTestContext({
            constraints: [otherEntityConstraint()],
            customOutputs: [],
            enableInput: true,
        });
        homeAssistant.websocket.getState.mockReturnValue(undefined);
        controller.addOptionalInput(
            'testing',
            testingSchema,
            controller.onInputTesting.bind(controller),
        );

        const unhandled: unknown[] = [];
        const onUnhandled = (reason: unknown) => unhandled.push(reason);
        process.on('unhandledRejection', onUnhandled);
        try {
            const { done } = await sendInput(node, {
                payload: {
                    entity_id: 'binary_sensor.a',
                    old_state: entity('binary_sensor.a', 'off'),
                    new_state: entity('binary_sensor.a', 'on'),
                },
            });
            // Let any stray microtasks settle
            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(unhandled).toEqual([]);
            expect(done).toHaveBeenCalledWith();
            expect(node.error).toHaveBeenCalledWith(expect.any(ConfigError));
            expect(status.setFailed).toHaveBeenCalledWith(
                'home-assistant.status.error',
            );
            expect(node.send).not.toHaveBeenCalled();
        } finally {
            process.off('unhandledRejection', onUnhandled);
        }
    });

    it('evaluates constraints targeting an existing entity for current_state and previous_state', async () => {
        const currentCtx = createTestContext({
            constraints: [
                otherEntityConstraint({
                    targetValue: 'sensor.other',
                    propertyType: PropertyType.CurrentState,
                    propertyValue: 'new_state.state',
                    comparatorValue: 'on',
                }),
            ],
            customOutputs: [],
        });
        currentCtx.homeAssistant.websocket.getState.mockReturnValue(
            entity('sensor.other', 'on') as any,
        );

        await currentCtx.controller.onEntityStateChanged(
            stateChanged('off', 'on'),
        );
        expect(sent(currentCtx.node)).toEqual([['binary_sensor.a', 0, 'on']]);

        const prevCtx = createTestContext({
            constraints: [
                otherEntityConstraint({
                    targetValue: 'sensor.other',
                    propertyType: PropertyType.PreviousState,
                    propertyValue: 'old_state.state',
                    comparatorValue: 'on',
                }),
            ],
            customOutputs: [],
        });
        prevCtx.homeAssistant.websocket.getState.mockReturnValue(
            entity('sensor.other', 'on') as any,
        );

        await prevCtx.controller.onEntityStateChanged(
            stateChanged('off', 'on'),
        );
        expect(sent(prevCtx.node)).toEqual([['binary_sensor.a', 1, 'on']]);
    });
});
