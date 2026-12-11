import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes, ValueIntegrationMode } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import {
    inputs,
    inputSchema,
    TextNode,
    TextNodeProperties,
} from '../../../../src/nodes/text';
import TextController from '../../../../src/nodes/text/TextController';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';

setupControllerTestHarnessGlobals();

class TestNode extends EventEmitter {
    id = 'text_node';
    config = {
        mode: ValueIntegrationMode.Set,
        value: 'payload',
        valueType: TypedInputTypes.Message,
        outputProperties: [],
    } as unknown as TextNodeProperties;

    debug = vi.fn();
    status = vi.fn();

    context() {
        return { flow: { get: vi.fn() }, global: { get: vi.fn() } };
    }
}

function createTextController(haConfig: Record<string, unknown> = {}) {
    const node = new TestNode();
    const integration = mock<InputEntityIntegration>({
        isConnected: true,
        isIntegrationLoaded: true,
    });
    integration.waitForIntegration.mockResolvedValue(true);
    integration.getEntityHomeAssistantConfigValue.mockImplementation(
        (key) => haConfig[key] as string | number | undefined,
    );
    integration.updateValue.mockResolvedValue(undefined);
    // eslint-disable-next-line no-new
    new TextController({
        node: node as unknown as TextNode,
        status: mock<Status>(),
        inputService: new InputService<TextNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        integration,
        ...createControllerDependencies(
            node as unknown as TextNode,
            mock<HomeAssistant>(),
        ),
    });
    const inputHandler = node.listeners('input')[0] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;

    return {
        integration,
        async input(payload: unknown) {
            const done = vi.fn<NodeDone>();
            await inputHandler({ payload }, vi.fn<NodeSend>(), done);
            return { done };
        },
    };
}

describe('TextController', function () {
    it.each([
        { name: 'no pattern', haConfig: {} },
        { name: 'a pattern that matches "null"', haConfig: { pattern: '.*' } },
    ])('rejects null without sending it: $name', async function ({ haConfig }) {
        const { integration, input } = createTextController(haConfig);

        const { done } = await input(null);

        expect(integration.updateValue).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: 'ha-text.error.value_null',
            }),
        );
    });

    it('sends an empty string', async function () {
        const { integration, input } = createTextController();

        await input('');

        expect(integration.updateValue).toHaveBeenCalledExactlyOnceWith(
            '',
            undefined,
        );
    });
});
