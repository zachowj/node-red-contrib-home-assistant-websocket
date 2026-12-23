import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../src/common/controllers/helpers';
import InputEntityIntegration from '../../../src/common/integration/InputEntityIntegration';
import InputService, {
    NodeInputs,
} from '../../../src/common/services/InputService';
import Status from '../../../src/common/status/Status';
import { TypedInputTypes, ValueIntegrationMode } from '../../../src/const';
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

const VERSIONED = '5.1.0';
const UNVERSIONED = '5.0.0';

const NODES = [
    {
        name: 'number',
        Controller: valueEntityControllers(numberRule).Controller,
        module: number,
        value: 5,
        sent: 5,
        haConfig: {},
    },
    {
        name: 'text',
        Controller: valueEntityControllers(textRule).Controller,
        module: text,
        value: 'hi',
        sent: 'hi',
        haConfig: {},
    },
    {
        name: 'select',
        Controller: valueEntityControllers(selectRule).Controller,
        module: select,
        value: 'a',
        sent: 'a',
        haConfig: { options: ['a', 'b'] },
    },
    {
        name: 'time entity',
        Controller: valueEntityControllers(timeEntityRule).Controller,
        module: timeEntity,
        value: '12:30',
        sent: '12:30:00',
        haConfig: {},
    },
];

type NodeCase = (typeof NODES)[number];

function createController(
    { Controller, module, haConfig }: NodeCase,
    {
        companionVersion = VERSIONED,
        available,
        availableType,
    }: {
        companionVersion?: string;
        available?: string;
        availableType?: string;
    } = {},
) {
    const node = Object.assign(new EventEmitter(), {
        id: 'input_node',
        config: {
            mode: ValueIntegrationMode.Set,
            value: 'payload',
            valueType: TypedInputTypes.Message,
            available,
            availableType,
            outputProperties: [],
        },
        debug: vi.fn(),
        status: vi.fn(),
        context() {
            return { flow: { get: vi.fn() }, global: { get: vi.fn() } };
        },
    });
    const integration = mock<InputEntityIntegration>({
        isConnected: true,
        isIntegrationLoaded: true,
    });
    integration.waitForIntegration.mockResolvedValue(true);
    integration.getEntityHomeAssistantConfigValue.mockImplementation(
        (key) => (haConfig as Record<string, any>)[key],
    );
    integration.updateValue.mockResolvedValue(undefined);
    integration.updateAvailable.mockResolvedValue(undefined);
    const status = mock<Status>();
    const homeAssistant = mock<HomeAssistant>({
        integrationVersion: companionVersion,
    });
    // eslint-disable-next-line no-new
    new (Controller as any)({
        node,
        status,
        inputService: new InputService({
            inputs: module.inputs as NodeInputs,
            nodeConfig: node.config as any,
            schema: module.inputSchema,
        }),
        integration,
        ...createControllerDependencies(node as any, homeAssistant),
    });
    const inputHandler = node.listeners('input')[0] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;

    return {
        integration,
        status,
        async input(message: NodeMessage) {
            const done = vi.fn<NodeDone>();
            const send = vi.fn<NodeSend>();
            await inputHandler(message, send, done);
            return { done, send };
        },
    };
}

describe.each(NODES)('$name Set node Available', function (nodeCase) {
    it('sends the default Available with the value', async function () {
        const { integration, input } = createController(nodeCase);

        await input({ payload: nodeCase.value });

        expect(integration.updateValue).toHaveBeenCalledExactlyOnceWith(
            nodeCase.sent,
            true,
        );
    });

    it('sends unavailable with the value', async function () {
        const { integration, input, status } = createController(nodeCase, {
            available: 'false',
            availableType: 'bool',
        });

        await input({ payload: nodeCase.value });

        expect(integration.updateValue).toHaveBeenCalledExactlyOnceWith(
            nodeCase.sent,
            false,
        );
        expect(status.setUnavailable).toHaveBeenCalledOnce();
    });

    it.each([
        { available: false, status: 'setUnavailable' as const },
        { available: true, status: 'setSuccess' as const },
    ])(
        'sends available $available on its own when the value is missing',
        async function ({ available, status: statusCall }) {
            const { integration, input, status } = createController(nodeCase, {
                available: 'available',
                availableType: 'msg',
            });

            const { done, send } = await input({ available });

            expect(integration.updateValue).not.toHaveBeenCalled();
            expect(integration.updateAvailable).toHaveBeenCalledExactlyOnceWith(
                available,
            );
            expect(status[statusCall]).toHaveBeenCalledOnce();
            expect(send).toHaveBeenCalledOnce();
            expect(done).toHaveBeenCalledExactlyOnceWith();
        },
    );

    it('sends nothing when neither the value nor Available resolves', async function () {
        const { integration, input, status } = createController(nodeCase, {
            available: 'available',
            availableType: 'msg',
        });

        const { done, send } = await input({});

        expect(integration.updateValue).not.toHaveBeenCalled();
        expect(integration.updateAvailable).not.toHaveBeenCalled();
        expect(status.set).toHaveBeenCalledWith(
            expect.objectContaining({ fill: 'grey' }),
        );
        expect(send).toHaveBeenCalledOnce();
        expect(done).toHaveBeenCalledExactlyOnceWith();
    });

    it('treats a node saved without the setting as the default', async function () {
        const { integration, input } = createController(nodeCase, {
            companionVersion: UNVERSIONED,
        });

        await input({ payload: nodeCase.value });

        expect(integration.updateValue).toHaveBeenCalledExactlyOnceWith(
            nodeCase.sent,
            undefined,
        );
    });

    describe('with an older companion', function () {
        it('leaves out the default Available', async function () {
            const { integration, input } = createController(nodeCase, {
                companionVersion: UNVERSIONED,
                available: 'true',
                availableType: 'bool',
            });

            await input({ payload: nodeCase.value });

            expect(integration.updateValue).toHaveBeenCalledExactlyOnceWith(
                nodeCase.sent,
                undefined,
            );
        });

        it.each([
            {
                name: 'a custom setting',
                config: { available: 'available', availableType: 'msg' },
                message: { available: false },
            },
            {
                name: 'Available from the message',
                config: { available: 'true', availableType: 'bool' },
                message: { payload: { available: false } },
            },
        ])('refuses $name', async function ({ config, message }) {
            const { integration, input } = createController(nodeCase, {
                companionVersion: UNVERSIONED,
                ...config,
            });

            const { done } = await input(message as NodeMessage);

            expect(integration.updateValue).not.toHaveBeenCalled();
            expect(integration.updateAvailable).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    message: expect.stringContaining(VERSIONED),
                }),
            );
        });
    });
});
