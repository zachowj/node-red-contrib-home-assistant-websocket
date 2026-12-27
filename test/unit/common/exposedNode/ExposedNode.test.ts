import { afterEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import ExposedNode from '../../../../src/common/exposedNode/ExposedNode';
import BidirectionalEntityIntegration from '../../../../src/common/integration/BidirectionalEntityIntegration';
import State from '../../../../src/common/State';
import { HaEvent } from '../../../../src/homeAssistant';
import { shownStatus } from '../../../helpers/exposedNodes';
import {
    buildNode,
    closeAllNodes,
    createServer,
    RuntimeNode,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

const message = { payload: 'from HA' };

const triggered = {
    fill: 'green',
    shape: 'dot',
    text: expect.stringMatching(/^triggered/),
};

function createState(enabled: boolean) {
    let isEnabled = enabled;
    const state = mock<State>();
    state.isEnabled.mockImplementation(() => isEnabled);
    state.setEnabled.mockImplementation(async (value: boolean) => {
        isEnabled = value;
    });
    return state;
}

function createExposed({
    outputs = 3,
    enabled = true,
    exposeAs = true,
    ownState,
}: {
    outputs?: number;
    enabled?: boolean;
    exposeAs?: boolean;
    ownState?: State;
} = {}) {
    const { homeAssistant, server } = createServer();
    const state = createState(enabled);
    const integration = mock<BidirectionalEntityIntegration>();
    integration.updateStateAndAttributes.mockResolvedValue({} as never);
    const configNode = buildNode(
        function (this: any) {
            Object.assign(this, { state, integration });
        },
        { id: 'switch' },
    );
    let exposedNode!: ExposedNode;
    const node = buildNode(
        function (this: any, config) {
            this.id = config.id;
            this.config = config;
            this.wires = config.wires;
            exposedNode = new ExposedNode({
                node: this,
                homeAssistant,
                serverConfigNode: server as never,
                createOwnState: ownState && (() => ownState),
            });
        },
        {
            id: 'node',
            exposeAsEntityConfig: exposeAs ? 'switch' : 'missing',
            wires: Array.from({ length: outputs }, () => []),
        },
    );

    return { configNode, exposedNode, integration, node, state };
}

// The listener runs after a microtask, so wait for it
async function trigger(configNode: RuntimeNode, outputPath: string) {
    configNode.emit(HaEvent.AutomationTriggered, {
        output_path: outputPath,
        message,
    });
    await new Promise(setImmediate);
}

afterEach(closeAllNodes);

describe('ExposedNode', function () {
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
            const { configNode, node } = createExposed();

            await trigger(configNode, path);

            expect(node.send).toHaveBeenCalledExactlyOnceWith(expected);
            expect(shownStatus(node)).toEqual(triggered);
        });

        it('"0" on a node with one output sends to it', async function () {
            const { configNode, node } = createExposed({ outputs: 1 });

            await trigger(configNode, '0');

            expect(node.send).toHaveBeenCalledExactlyOnceWith([[message]]);
        });

        it.each(['4', '4,5', 'abc'])(
            '"%s" matches no output and sends nothing',
            async function (path) {
                const { configNode, node } = createExposed();

                await trigger(configNode, path);

                expect(node.send).not.toHaveBeenCalled();
                expect(node.status).not.toHaveBeenCalled();
            },
        );

        it('sends nothing from a node with no outputs', async function () {
            const { configNode, node } = createExposed({ outputs: 0 });

            await trigger(configNode, '0');

            expect(node.send).not.toHaveBeenCalled();
        });
    });

    describe('enabled', function () {
        it('ignores a trigger while the exposed switch is off', async function () {
            const { configNode, node } = createExposed({
                enabled: false,
            });

            await trigger(configNode, '0');

            expect(node.send).not.toHaveBeenCalled();
            expect(node.status).not.toHaveBeenCalled();
        });

        it.each([true, false])(
            'isEnabled follows the exposed switch (%s)',
            function (enabled) {
                const { exposedNode } = createExposed({ enabled });

                expect(exposedNode.isEnabled).toBe(enabled);
            },
        );

        it('isEnabled is true when the node is not exposed', function () {
            const { exposedNode } = createExposed({ exposeAs: false });

            expect(exposedNode.isEnabled).toBe(true);
        });

        it.each([true, false])(
            'setEnabled(%s) updates Home Assistant and the state',
            async function (enable) {
                const { exposedNode, integration, state } = createExposed({
                    enabled: !enable,
                });

                exposedNode.setEnabled(enable);

                expect(
                    integration.updateStateAndAttributes,
                ).toHaveBeenCalledExactlyOnceWith(enable, {});
                expect(state.setEnabled).toHaveBeenCalledExactlyOnceWith(
                    enable,
                );
                expect(exposedNode.isEnabled).toBe(enable);
            },
        );

        it('setEnabled logs a failed Home Assistant update', async function () {
            const { exposedNode, integration, node } = createExposed();
            integration.updateStateAndAttributes.mockRejectedValue(
                new Error('update failed'),
            );

            exposedNode.setEnabled(false);
            await new Promise(setImmediate);

            expect(node.error).toHaveBeenCalledExactlyOnceWith(
                'Error updating entity. Error Message: update failed',
            );
        });

        it('a node that is not exposed uses its own state', function () {
            const ownState = createState(false);
            const { exposedNode, integration } = createExposed({
                exposeAs: false,
                ownState,
            });
            expect(exposedNode.isEnabled).toBe(false);

            exposedNode.setEnabled(true);

            expect(exposedNode.isEnabled).toBe(true);
            expect(integration.updateStateAndAttributes).not.toHaveBeenCalled();
        });

        it('an exposed node follows the switch and not its own state', function () {
            const { exposedNode } = createExposed({
                ownState: createState(false),
            });

            expect(exposedNode.isEnabled).toBe(true);
        });

        it('setEnabled does nothing when the node is not exposed', function () {
            const { exposedNode } = createExposed({ exposeAs: false });

            expect(() => exposedNode.setEnabled(false)).not.toThrow();
        });
    });

    it('stops listening when the node closes', async function () {
        const { configNode, node } = createExposed();
        node.emit('close', false, vi.fn());

        await trigger(configNode, '0');

        expect(node.send).not.toHaveBeenCalled();
        expect(configNode.listenerCount(HaEvent.AutomationTriggered)).toBe(0);
    });
});
