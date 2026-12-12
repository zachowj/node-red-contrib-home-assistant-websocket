import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import ConfigError from '../../../../src/common/errors/ConfigError';
import ComparatorService from '../../../../src/common/services/ComparatorService';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import Status from '../../../../src/common/status/Status';
import TransformState from '../../../../src/common/TransformState';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import { PollStateNode } from '../../../../src/nodes/poll-state';
import PollStateController from '../../../../src/nodes/poll-state/PollStateController';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';

setupControllerTestHarnessGlobals();

const ENTITY_ID = 'binary_sensor.backdoor';

function setup({
    state,
    running,
}: {
    state?: { entity_id: string; state: string };
    running: boolean;
}) {
    const node = Object.assign(new EventEmitter(), {
        id: 'node_1',
        config: {
            entityId: ENTITY_ID,
            stateType: 'str',
            ifState: '',
            ifStateType: 'str',
            ifStateOperator: 'is',
            outputProperties: [],
        },
        debug: vi.fn(),
        send: vi.fn(),
    }) as unknown as PollStateNode;

    const homeAssistant = mockDeep<HomeAssistant>();
    homeAssistant.websocket.getState.mockReturnValue(state as any);
    homeAssistant.isHomeAssistantRunning = running;

    const status = mock<Status>();
    const comparatorService = mock<ComparatorService>();
    comparatorService.getComparatorResult.mockResolvedValue(true);
    const transformState = mock<TransformState>();
    transformState.transform.mockImplementation((_t, value) => value);
    const typedInputService = mock<TypedInputService>();

    const controller = new PollStateController({
        comparatorService,
        homeAssistant,
        jsonataService: mock<JSONataService>(),
        node,
        nodeRedContextService: mock<NodeRedContextService>(),
        status,
        transformState,
        typedInputService,
    });

    return { controller, node, status };
}

describe('PollStateController.onTimer', () => {
    it('skips silently when entity is missing and Home Assistant is not running', async () => {
        const { controller, node } = setup({ running: false });

        await expect(controller.onTimer()).resolves.toBeUndefined();
        expect(node.send).not.toHaveBeenCalled();
    });

    it('throws when entity is missing and Home Assistant is running', async () => {
        const { controller } = setup({ running: true });

        await expect(controller.onTimer()).rejects.toBeInstanceOf(ConfigError);
    });

    it('still polls a cached entity while Home Assistant is not running', async () => {
        const { controller, node } = setup({
            running: false,
            state: { entity_id: ENTITY_ID, state: 'off' },
        });

        await controller.onTimer();

        expect(node.send).toHaveBeenCalledTimes(1);
    });
});
