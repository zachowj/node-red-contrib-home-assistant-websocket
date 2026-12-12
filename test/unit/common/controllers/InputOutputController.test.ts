import { EventEmitter } from 'events';
import Joi from 'joi';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import InputOutputController, {
    InputOutputControllerOptions,
    InputProperties,
} from '../../../../src/common/controllers/InputOutputController';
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

    protected async onInput({ done }: InputProperties) {
        this.handled();
        done();
    }
}

function setup() {
    const node = Object.assign(new EventEmitter(), { debug: vi.fn() });
    const controller = new TestController({
        node,
        status: mock<Status>(),
        inputService: mock<InputService<NodeProperties>>(),
    } as unknown as InputOutputControllerOptions<BaseNode, NodeProperties>);
    const inputHandler = node.listeners('input')[0] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;

    return { controller, inputHandler };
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
});
