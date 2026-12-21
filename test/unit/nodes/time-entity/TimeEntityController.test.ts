import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes, ValueIntegrationMode } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import {
    inputs,
    inputSchema,
    TimeEntityNode,
    TimeEntityNodeProperties,
} from '../../../../src/nodes/time-entity';
import TimeEntityController from '../../../../src/nodes/time-entity/TimeEntityController';
import TimeEntityOutputController from '../../../../src/nodes/time-entity/TimeEntityOutputController';
import {
    NodeDone,
    NodeMessage,
    NodeSend,
    ServerNodeConfig,
} from '../../../../src/types/nodes';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';

setupControllerTestHarnessGlobals();

class TestNode extends EventEmitter {
    id = 'time_entity_node';
    config: TimeEntityNodeProperties;

    debug = vi.fn();
    send = vi.fn();
    status = vi.fn();

    constructor(mode: ValueIntegrationMode) {
        super();
        this.config = {
            mode,
            value: 'payload',
            valueType: TypedInputTypes.Message,
            outputProperties: [],
        } as unknown as TimeEntityNodeProperties;
    }

    context() {
        return { flow: { get: vi.fn() }, global: { get: vi.fn() } };
    }

    // The last status text up to the date suffix (times have no spaces)
    get statusValue(): string {
        return this.status.mock.lastCall?.[0].text.split(' ')[0];
    }
}

function createStatus(node: TestNode) {
    return new Status({
        config: {} as ServerNodeConfig,
        node: node as unknown as TimeEntityNode,
    });
}

function createTimeEntityController(
    mode: ValueIntegrationMode,
    storedValue?: string,
) {
    const node = new TestNode(mode);
    const integration = mock<InputEntityIntegration>({
        isConnected: true,
        isIntegrationLoaded: true,
    });
    integration.waitForIntegration.mockResolvedValue(true);
    integration.updateValue.mockResolvedValue(undefined);
    integration.getEntityConfigNode.mockReturnValue({
        emit: vi.fn(),
        state: {
            getLastPayload: () =>
                storedValue === undefined ? undefined : { state: storedValue },
        },
    } as unknown as EntityConfigNode);
    // eslint-disable-next-line no-new
    new TimeEntityController({
        node: node as unknown as TimeEntityNode,
        status: createStatus(node),
        inputService: new InputService<TimeEntityNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        integration,
        ...createControllerDependencies(
            node as unknown as TimeEntityNode,
            mock<HomeAssistant>(),
        ),
    });
    const inputHandler = node.listeners('input')[0] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;

    return {
        node,
        async input(payload?: unknown) {
            const done = vi.fn<NodeDone>();
            await inputHandler({ payload }, vi.fn<NodeSend>(), done);
            expect(done).toHaveBeenCalledExactlyOnceWith();
        },
    };
}

describe('TimeEntityController', function () {
    it('shows the stored time in get mode', async function () {
        const { input, node } = createTimeEntityController(
            ValueIntegrationMode.Get,
            '12:30:00',
        );

        await input();

        expect(node.statusValue).toBe('12:30:00');
    });

    it('shows success in get mode with no stored time', async function () {
        const { input, node } = createTimeEntityController(
            ValueIntegrationMode.Get,
        );

        await input();

        expect(node.statusValue).toBe('success');
    });

    it('shows the formatted time in set mode', async function () {
        const { input, node } = createTimeEntityController(
            ValueIntegrationMode.Set,
        );

        await input('7:05');

        expect(node.statusValue).toBe('07:05:00');
    });
});

describe('TimeEntityOutputController', function () {
    it('shows the new time in listen mode', async function () {
        const node = new TestNode(ValueIntegrationMode.Listen);
        const controller = new TimeEntityOutputController({
            node: node as unknown as TimeEntityNode,
            status: createStatus(node),
            ...createControllerDependencies(
                node as unknown as TimeEntityNode,
                mock<HomeAssistant>(),
            ),
        });

        await controller.onValueChange('12:30:00', '11:00:00');

        expect(node.statusValue).toBe('12:30:00');
        expect(node.send).toHaveBeenCalledOnce();
    });
});
