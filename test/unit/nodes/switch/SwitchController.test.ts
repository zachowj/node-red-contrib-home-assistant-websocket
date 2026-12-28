import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import Events from '../../../../src/common/events/Events';
import BidirectionalEntityIntegration from '../../../../src/common/integration/BidirectionalEntityIntegration';
import InputService from '../../../../src/common/services/InputService';
import State from '../../../../src/common/State';
import { TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import { inputs, inputSchema, SwitchNode } from '../../../../src/nodes/switch';
import SwitchController from '../../../../src/nodes/switch/SwitchController';
import { NodeMessage } from '../../../../src/types/nodes';
import {
    createOutputControllerDeps,
    describeOutputProperties,
    FakeOutputNode,
    outputProperty,
    setupOutputPropertiesRed,
} from '../../../helpers/outputPropertiesHarness';

function createSwitch({
    enabled = true,
    config = {},
    node = new FakeOutputNode({
        name: 'switch',
        server: 'server_1',
        outputOnStateChange: false,
        outputProperties: [],
        ...config,
    }),
}: {
    enabled?: boolean;
    config?: Record<string, unknown>;
    node?: FakeOutputNode;
} = {}) {
    let isEnabled = enabled;
    const state = mock<State>();
    state.isEnabled.mockImplementation(() => isEnabled);
    state.setEnabled.mockImplementation(async (value: boolean) => {
        isEnabled = value;
    });
    const integration = mock<BidirectionalEntityIntegration>();
    integration.updateHomeAssistant.mockResolvedValue(undefined);
    const entityConfigNode = mock<EntityConfigNode>({
        state,
        integration,
    });
    const deps = createOutputControllerDeps(node);
    const controller = new SwitchController({
        ...deps,
        entityConfigEvents: mock<Events>(),
        entityConfigNode,
        inputService: new InputService({
            inputs,
            nodeConfig: node.config as any,
            schema: inputSchema,
        }),
        node: node as unknown as SwitchNode,
    });

    return {
        controller,
        integration,
        node,
        state,
        status: deps.status,
    };
}

async function sendInput(node: FakeOutputNode, message: NodeMessage) {
    const send = vi.fn();
    const done = vi.fn();
    const [handler] = node.listeners('input') as ((
        ...args: unknown[]
    ) => Promise<void>)[];
    await handler(message, send, done);
    return { send, done };
}

describe('SwitchController', function () {
    beforeAll(function () {
        setupOutputPropertiesRed();
        vi.mocked(RED._).mockImplementation((key: string) => key);
    });

    describe('input', function () {
        it('sends the message on the first output when on', async function () {
            const { node, status } = createSwitch();
            const message: NodeMessage = { payload: 'hello' };

            const { send, done } = await sendInput(node, message);

            expect(send).toHaveBeenCalledExactlyOnceWith({
                payload: 'hello',
                outputType: 'input',
            });
            expect(status.setSuccess).toHaveBeenCalledWith('input');
            expect(done).not.toHaveBeenCalled();
        });

        it('sends the message on the second output when off', async function () {
            const { node, status } = createSwitch({ enabled: false });

            const { send } = await sendInput(node, { payload: 'hello' });

            expect(send).toHaveBeenCalledExactlyOnceWith([
                null,
                { payload: 'hello', outputType: 'input' },
            ]);
            expect(status.setFailed).toHaveBeenCalledWith('input');
        });

        it.each([true, false])(
            'msg.enable %s sets the switch and updates Home Assistant',
            async function (enable) {
                const { node, state, integration } = createSwitch({
                    enabled: !enable,
                });

                const { send, done } = await sendInput(node, { enable });

                expect(state.setEnabled).toHaveBeenCalledExactlyOnceWith(
                    enable,
                );
                expect(state.isEnabled()).toBe(enable);
                expect(integration.updateHomeAssistant).toHaveBeenCalledOnce();
                expect(
                    state.setEnabled.mock.invocationCallOrder[0],
                ).toBeLessThan(
                    integration.updateHomeAssistant.mock.invocationCallOrder[0],
                );
                expect(send).not.toHaveBeenCalled();
                expect(done).toHaveBeenCalledExactlyOnceWith();
            },
        );

        it('passes a failed Home Assistant update to done', async function () {
            const { node, integration } = createSwitch();
            const error = new Error('update failed');
            integration.updateHomeAssistant.mockRejectedValue(error);

            const { send, done } = await sendInput(node, { enable: false });

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(error);
        });

        it.each(['true', 1, null])(
            'a non-boolean msg.enable (%j) passes the message through',
            async function (enable) {
                const { node, state, integration } = createSwitch();

                const { send } = await sendInput(node, { enable });

                expect(state.setEnabled).not.toHaveBeenCalled();
                expect(integration.updateHomeAssistant).not.toHaveBeenCalled();
                expect(send).toHaveBeenCalledExactlyOnceWith({
                    enable,
                    outputType: 'input',
                });
            },
        );
    });

    describe('state change', function () {
        it('does nothing when output on state change is off', async function () {
            const { controller, node } = createSwitch();

            await controller.onStateChange({ state: true, changed: true });

            expect(node.send).not.toHaveBeenCalled();
        });

        it('does nothing when the state did not change', async function () {
            const { controller, node } = createSwitch({
                config: { outputOnStateChange: true },
            });

            await controller.onStateChange({ state: true, changed: false });

            expect(node.send).not.toHaveBeenCalled();
        });

        it.each([
            { enabled: true, expected: [{ state: true }, null] },
            { enabled: false, expected: [null, { state: false }] },
        ])(
            'sends on the output for enabled $enabled',
            async function ({ enabled, expected }) {
                const { controller, node } = createSwitch({
                    enabled,
                    config: {
                        outputOnStateChange: true,
                        outputProperties: [
                            outputProperty(
                                TypedInputTypes.EntityState,
                                '',
                                'msg',
                                'state',
                            ),
                        ],
                    },
                });

                await controller.onStateChange({
                    state: enabled,
                    changed: true,
                });

                expect(node.send).toHaveBeenCalledExactlyOnceWith(expected);
            },
        );

        // The docs usage example turns the boolean state into on/off this way
        it.each([
            { enabled: true, expected: [{ state: 'on' }, null] },
            { enabled: false, expected: [null, { state: 'off' }] },
        ])(
            'JSONata gets the boolean state, enabled $enabled',
            async function ({ enabled, expected }) {
                const { controller, node } = createSwitch({
                    enabled,
                    config: {
                        outputOnStateChange: true,
                        outputProperties: [
                            outputProperty(
                                TypedInputTypes.JSONata,
                                '$entity().state = true ? "on" : "off"',
                                'msg',
                                'state',
                            ),
                        ],
                    },
                });

                await controller.onStateChange({
                    state: enabled,
                    changed: true,
                });

                expect(node.send).toHaveBeenCalledExactlyOnceWith(expected);
            },
        );
    });

    describe('trigger', function () {
        it('a trigger goes to the on output when on', function () {
            const { controller, node, status } = createSwitch();

            controller.onTrigger({
                output_path: '0',
                message: { payload: 'from HA' },
            });

            expect(node.send).toHaveBeenCalledExactlyOnceWith({
                topic: 'triggered',
                payload: 'from HA',
            });
            expect(status.setSuccess).toHaveBeenCalledWith(
                'home-assistant.status.triggered',
            );
        });

        it('a trigger goes to the off output when off', function () {
            const { controller, node, status } = createSwitch({
                enabled: false,
            });

            controller.onTrigger({
                output_path: '0',
                message: { payload: 'from HA' },
            });

            expect(node.send).toHaveBeenCalledExactlyOnceWith([
                null,
                { topic: 'triggered', payload: 'from HA' },
            ]);
            expect(status.setFailed).toHaveBeenCalledWith(
                'home-assistant.status.triggered',
            );
        });

        it('keeps a topic from the trigger message', function () {
            const { controller, node } = createSwitch();

            controller.onTrigger({
                output_path: '0',
                message: { topic: 'custom' },
            });

            expect(node.send).toHaveBeenCalledExactlyOnceWith({
                topic: 'custom',
            });
        });
    });
});

describeOutputProperties({
    title: 'Switch state change',
    config: { outputOnStateChange: true },
    async run(outputProperties, node) {
        node.config.outputProperties = outputProperties;
        const { controller } = createSwitch({ node });
        await controller.onStateChange({ state: true, changed: true });
        return node.send.mock.calls[0]?.[0]?.[0];
    },
});
