import { EventEmitter } from 'events';
import Joi from 'joi';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../../../src/common/controllers/InputOutputController';
import Integration from '../../../../src/common/integration/Integration';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import {
    BaseNode,
    NodeDone,
    NodeMessage,
    NodeProperties,
    NodeSend,
} from '../../../../src/types/nodes';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';

setupControllerTestHarnessGlobals();

class TestController extends InputOutputController<BaseNode, NodeProperties> {
    public readonly handled = vi.fn();

    protected async onInput({ done, message }: InputProperties) {
        // The first input takes longer than those after it
        if (message.payload === 'first') {
            await new Promise((resolve) => setTimeout(resolve, 10));
        }
        this.handled(message.payload);
        done();
    }
}

function setup(integration?: Integration) {
    const node = Object.assign(new EventEmitter(), { debug: vi.fn() });
    const status = mock<Status>();
    const inputService = mock<InputService<NodeProperties>>();
    inputService.parse.mockImplementation((message) => message as never);
    const controller = new TestController({
        node,
        status,
        inputService,
        integration,
    } as unknown as InputOutputControllerOptions<BaseNode, NodeProperties>);
    const inputHandler = node.listeners('input')[0] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;

    return { controller, inputHandler, status };
}

describe('InputOutputController', function () {
    it('completes an input once, with the error, when its optional input handler throws', async function () {
        const { controller, inputHandler } = setup();
        const error = new Error('optional input failed');
        controller.addOptionalInput(
            'reset',
            Joi.object({ reset: Joi.any().required() }).unknown(true),
            () => {
                throw error;
            },
        );
        const done = vi.fn<NodeDone>();

        await inputHandler({ reset: true }, vi.fn<NodeSend>(), done);

        expect(done).toHaveBeenCalledExactlyOnceWith(error);
        expect(controller.handled).not.toHaveBeenCalled();
    });

    it('holds inputs until the integration loads, then runs them in order', async function () {
        let integrationLoaded!: () => void;
        const loaded = new Promise<boolean>((resolve) => {
            integrationLoaded = () => resolve(true);
        });
        const integration = {
            isConnected: true,
            isIntegrationLoaded: false,
            waitForIntegration: () => loaded,
        };
        const { controller, inputHandler, status } = setup(
            integration as unknown as Integration,
        );
        const done = vi.fn<NodeDone>();

        const inputs = ['first', 'second'].map((payload) =>
            inputHandler({ payload }, vi.fn<NodeSend>(), done),
        );
        await new Promise((resolve) => setImmediate(resolve));

        expect(controller.handled).not.toHaveBeenCalled();
        expect(status.setWaiting).toHaveBeenLastCalledWith([
            'home-assistant.status.waiting_for_integration',
            { count: 2 },
        ]);

        integration.isIntegrationLoaded = true;
        integrationLoaded();
        await Promise.all(inputs);

        expect(controller.handled.mock.calls).toEqual([['first'], ['second']]);
    });
});
