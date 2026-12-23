import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../src/common/controllers/helpers';
import InputEntityIntegration from '../../../src/common/integration/InputEntityIntegration';
import InputService from '../../../src/common/services/InputService';
import Status from '../../../src/common/status/Status';
import { TypedInputTypes } from '../../../src/const';
import HomeAssistant from '../../../src/homeAssistant/HomeAssistant';
import * as number from '../../../src/nodes/number';
import numberRule from '../../../src/nodes/number/numberRule';
import * as select from '../../../src/nodes/select';
import selectRule from '../../../src/nodes/select/selectRule';
import * as text from '../../../src/nodes/text';
import textRule from '../../../src/nodes/text/textRule';
import * as timeEntity from '../../../src/nodes/time-entity';
import timeEntityRule from '../../../src/nodes/time-entity/timeEntityRule';
import { NodeDone, NodeMessage, NodeSend } from '../../../src/types/nodes';
import { setupControllerTestHarnessGlobals } from '../../helpers/controllerTestHarness';
import { valueEntityControllers } from '../../helpers/valueEntity';

setupControllerTestHarnessGlobals();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyController = new (props: any) => unknown;

async function inputWithUnsupportedMode(
    module: { inputs: unknown; inputSchema: unknown },
    Controller: AnyController,
) {
    const node = Object.assign(new EventEmitter(), {
        id: 'value_node',
        config: {
            mode: 'unsupported',
            value: 'payload',
            valueType: TypedInputTypes.Message,
            outputProperties: [],
        },
        debug: vi.fn(),
        send: vi.fn(),
        status: vi.fn(),
        context: () => ({ flow: { get: vi.fn() }, global: { get: vi.fn() } }),
    });
    const integration = mock<InputEntityIntegration>({
        isConnected: true,
        isIntegrationLoaded: true,
    });
    integration.waitForIntegration.mockResolvedValue(true);
    // eslint-disable-next-line no-new
    new Controller({
        node,
        status: mock<Status>(),
        inputService: new InputService({
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            inputs: module.inputs as any,
            nodeConfig: node.config,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            schema: module.inputSchema as any,
        }),
        integration,
        ...createControllerDependencies(node as never, mock<HomeAssistant>()),
    });
    const done = vi.fn<NodeDone>();
    await (
        node.listeners('input')[0] as (
            message: NodeMessage,
            send: NodeSend,
            done: NodeDone,
        ) => Promise<void>
    )({ payload: 'x' }, vi.fn<NodeSend>(), done);
    return done;
}

describe('value entity nodes with an unsupported mode', function () {
    it.each([
        {
            name: 'number',
            module: number,
            Controller: valueEntityControllers(numberRule).Controller,
        },
        {
            name: 'select',
            module: select,
            Controller: valueEntityControllers(selectRule).Controller,
        },
        {
            name: 'time-entity',
            module: timeEntity,
            Controller: valueEntityControllers(timeEntityRule).Controller,
        },
        {
            name: 'text',
            module: text,
            Controller: valueEntityControllers(textRule).Controller,
        },
    ])(
        '$name reports its own mode_not_supported key',
        async function ({ name, module, Controller }) {
            const done = await inputWithUnsupportedMode(
                module,
                Controller as AnyController,
            );

            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    message: `ha-${name}.error.mode_not_supported`,
                }),
            );
        },
    );
});
