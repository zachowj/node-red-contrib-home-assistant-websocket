import { NodeAPI, NodeContext } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import { NodeEvent } from '../../../../src/common/events/Events';
import InputService, {
    DataSource,
} from '../../../../src/common/services/InputService';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import { ActionNode, ActionNodeProperties } from '../../../../src/nodes/action';
import ActionController from '../../../../src/nodes/action/ActionController';
import { Queue } from '../../../../src/nodes/action/const';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';

type ConfigTargets = Pick<
    ActionNodeProperties,
    'areaId' | 'deviceId' | 'entityId' | 'floorId' | 'labelId'
>;

/** Runs the action node once and returns the target it sent. */
async function sentTarget(config: ConfigTargets, messageTarget?: unknown) {
    const node = mock<ActionNode>();
    const on = vi.fn().mockReturnValue(node);
    Object.assign(node, { on });
    node.config = {
        id: 'action',
        name: '',
        z: 'flow',
        type: 'api-call-service',
        version: 7,
        action: 'light.turn_on',
        data: '',
        dataType: TypedInputTypes.JSON,
        mergeContext: '',
        mustacheAltTags: false,
        queue: Queue.None,
        blockInputOverrides: false,
        outputProperties: [],
        ...config,
    };
    node.context.mockReturnValue(mockDeep<NodeContext>());
    setRED(mockDeep<NodeAPI>());

    const homeAssistant = mockDeep<HomeAssistant>({ isConnected: true });
    homeAssistant.websocket.getStates.mockReturnValue({});
    homeAssistant.websocket.getServices.mockReturnValue({});

    const inputService = mock<InputService<ActionNodeProperties>>();
    inputService.parse.mockReturnValue({
        action: {
            key: 'action',
            value: 'light.turn_on',
            source: DataSource.Message,
        },
        target: {
            key: 'target',
            value: messageTarget,
            source: DataSource.Message,
        },
    });
    node.controller = new ActionController({
        node,
        homeAssistant,
        inputService,
        jsonataService: mock<JSONataService>(),
        nodeRedContextService: mock<NodeRedContextService>(),
        typedInputService: mock<TypedInputService>(),
        status: mock<Status>(),
    });
    const handleInput = on.mock.calls.find(
        ([event]) => event === NodeEvent.Input,
    )?.[1] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;
    const done = vi.fn();
    await handleInput({ payload: {} }, vi.fn(), done);

    expect(done).toHaveBeenCalledExactlyOnceWith();
    expect(homeAssistant.websocket.callService).toHaveBeenCalledOnce();
    return homeAssistant.websocket.callService.mock.calls[0][3];
}

describe('ActionController target', () => {
    it.each([
        ['entityId', 'entity_id'],
        ['areaId', 'area_id'],
        ['deviceId', 'device_id'],
        ['floorId', 'floor_id'],
        ['labelId', 'label_id'],
    ])(
        'replaces the whole configured %s list with a shorter one from the message',
        async (configKey, targetKey) => {
            expect(
                await sentTarget(
                    { [configKey]: ['a', 'b', 'c'] },
                    { [targetKey]: ['x'] },
                ),
            ).toStrictEqual({ [targetKey]: ['x'] });
        },
    );

    it.each([
        { name: 'a string', value: 'light.x' },
        { name: 'a longer list', value: ['light.x', 'light.y', 'light.z'] },
        { name: 'an empty list', value: [] },
    ])('replaces a configured list with $name', async ({ value }) => {
        expect(
            await sentTarget(
                { entityId: ['light.a', 'light.b'] },
                { entity_id: value },
            ),
        ).toStrictEqual({ entity_id: value });
    });

    it('keeps configured target types the message does not set', async () => {
        expect(
            await sentTarget(
                { entityId: ['light.a', 'light.b'], areaId: ['kitchen'] },
                { entity_id: ['light.x'] },
            ),
        ).toStrictEqual({ entity_id: ['light.x'], area_id: 'kitchen' });
    });

    it.each([
        { name: 'no target', messageTarget: undefined },
        {
            name: 'an undefined entity_id',
            messageTarget: { entity_id: undefined },
        },
    ])(
        'sends the configured target when the message has $name',
        async ({ messageTarget }) => {
            expect(
                await sentTarget(
                    { entityId: ['light.a', 'light.b'], areaId: [] },
                    messageTarget,
                ),
            ).toStrictEqual({ entity_id: ['light.a', 'light.b'] });
        },
    );
});
