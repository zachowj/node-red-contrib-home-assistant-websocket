import { EventEmitter } from 'events';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import ExposeAsMixin from '../../../../src/common/controllers/ExposeAsMixin';
import OutputController from '../../../../src/common/controllers/OutputController';
import BidirectionalEntityIntegration from '../../../../src/common/integration/BidirectionalEntityIntegration';
import State from '../../../../src/common/State';
import { HaEvent } from '../../../../src/homeAssistant';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import {
    createOutputControllerDeps,
    FakeOutputNode,
    setupOutputPropertiesRed,
} from '../../../helpers/outputPropertiesHarness';

const ExposeAsController = ExposeAsMixin(OutputController);

const message = { payload: 'from HA' };

function createExposeAs({
    outputs = 3,
    enabled = true,
    exposeAs = true,
}: { outputs?: number; enabled?: boolean; exposeAs?: boolean } = {}) {
    const node = new FakeOutputNode({ name: 'node', server: 'server_1' });
    node.wires = Array.from({ length: outputs }, () => []);
    const deps = createOutputControllerDeps(node);
    const controller = new ExposeAsController(deps);

    let isEnabled = enabled;
    const state = mock<State>();
    state.isEnabled.mockImplementation(() => isEnabled);
    state.setEnabled.mockImplementation(async (value: boolean) => {
        isEnabled = value;
    });
    const integration = mock<BidirectionalEntityIntegration>();
    integration.updateStateAndAttributes.mockResolvedValue({} as never);
    const configNode = Object.assign(new EventEmitter(), {
        state,
        integration,
    }) as unknown as EntityConfigNode;
    if (exposeAs) controller.setExposeAsConfigNode(configNode);

    return {
        configNode,
        controller,
        integration,
        node,
        state,
        status: deps.status,
    };
}

// The listener runs after a microtask, so wait for it
async function trigger(configNode: EntityConfigNode, outputPath: string) {
    configNode.emit(HaEvent.AutomationTriggered, {
        output_path: outputPath,
        message,
    });
    await new Promise(setImmediate);
}

describe('ExposeAsMixin', function () {
    beforeAll(setupOutputPropertiesRed);

    describe('output path', function () {
        it.each([
            { path: '1', to: '1', expected: message },
            { path: '2', to: '2', expected: [null, message, null] },
            { path: '3', to: '3', expected: [null, null, message] },
            { path: '1,3', to: '1 and 3', expected: [message, null, message] },
            { path: '1, 3', to: '1 and 3', expected: [message, null, message] },
            { path: '2,5', to: '2', expected: [null, message, null] },
            {
                path: '0',
                to: 'all',
                expected: [[message], [message], [message]],
            },
            {
                path: '2,0',
                to: 'all',
                expected: [[message], [message], [message]],
            },
            {
                path: '',
                to: 'all',
                expected: [[message], [message], [message]],
            },
        ])('"$path" sends to $to', async function ({ path, expected }) {
            const { configNode, node, status } = createExposeAs();

            await trigger(configNode, path);

            expect(node.send).toHaveBeenCalledExactlyOnceWith(expected);
            expect(status.setSuccess).toHaveBeenCalledWith(
                'home-assistant.status.triggered',
            );
        });

        it('"0" on a node with one output sends to it', async function () {
            const { configNode, node } = createExposeAs({ outputs: 1 });

            await trigger(configNode, '0');

            expect(node.send).toHaveBeenCalledExactlyOnceWith([[message]]);
        });

        it.each(['4', '4,5', 'abc'])(
            '"%s" matches no output and sends nothing',
            async function (path) {
                const { configNode, node, status } = createExposeAs();

                await trigger(configNode, path);

                expect(node.send).not.toHaveBeenCalled();
                expect(status.setSuccess).not.toHaveBeenCalled();
            },
        );

        it('sends nothing from a node with no outputs', async function () {
            const { configNode, node } = createExposeAs({ outputs: 0 });

            await trigger(configNode, '0');

            expect(node.send).not.toHaveBeenCalled();
        });
    });

    describe('enabled', function () {
        it('ignores a trigger while the exposed switch is off', async function () {
            const { configNode, node, status } = createExposeAs({
                enabled: false,
            });

            await trigger(configNode, '0');

            expect(node.send).not.toHaveBeenCalled();
            expect(status.setSuccess).not.toHaveBeenCalled();
        });

        it.each([true, false])(
            'isEnabled follows the exposed switch (%s)',
            function (enabled) {
                const { controller } = createExposeAs({ enabled });

                expect(controller.isEnabled).toBe(enabled);
            },
        );

        it('isEnabled is true when the node is not exposed', function () {
            const { controller } = createExposeAs({ exposeAs: false });

            expect(controller.isEnabled).toBe(true);
            expect(controller.getExposeAsConfigEvents()).toBeUndefined();
        });

        it.each([true, false])(
            'enableExposeAs(%s) updates Home Assistant and the state',
            async function (enable) {
                const { controller, integration, state } = createExposeAs({
                    enabled: !enable,
                });

                controller.enableExposeAs(enable);

                expect(
                    integration.updateStateAndAttributes,
                ).toHaveBeenCalledExactlyOnceWith(enable, {});
                expect(state.setEnabled).toHaveBeenCalledExactlyOnceWith(
                    enable,
                );
                expect(controller.isEnabled).toBe(enable);
            },
        );

        it('enableExposeAs logs a failed Home Assistant update', async function () {
            const { controller, integration, node } = createExposeAs();
            integration.updateStateAndAttributes.mockRejectedValue(
                new Error('update failed'),
            );

            controller.enableExposeAs(false);
            await new Promise(setImmediate);

            expect(node.error).toHaveBeenCalledExactlyOnceWith(
                'Error updating entity. Error Message: update failed',
            );
        });

        it('enableExposeAs does nothing when the node is not exposed', function () {
            const { controller } = createExposeAs({ exposeAs: false });

            expect(() => controller.enableExposeAs(false)).not.toThrow();
        });
    });

    it('stops listening when the node closes', async function () {
        const { configNode, node } = createExposeAs();
        node.emit('close', false, vi.fn());

        await trigger(configNode, '0');

        expect(node.send).not.toHaveBeenCalled();
        expect(configNode.listenerCount(HaEvent.AutomationTriggered)).toBe(0);
    });
});
