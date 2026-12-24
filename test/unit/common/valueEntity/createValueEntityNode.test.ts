import { afterEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import { IntegrationEvent } from '../../../../src/common/integration/Integration';
import { createValueEntityNode } from '../../../../src/common/valueEntity/createValueEntityNode';
import numberNode from '../../../../src/nodes/number';
import numberRule from '../../../../src/nodes/number/numberRule';
import {
    buildNode,
    closeAllNodes,
    createEntityConfig,
    createServer,
    fixtureConfig,
    RuntimeNode,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

function setup(
    mode: string,
    constructor: (this: any, config: any) => void = numberNode,
) {
    const server = createServer();
    const entityConfig = createEntityConfig('number', 'number-entity');
    const node = buildNode(
        constructor,
        fixtureConfig('number', 'number-set', {
            mode,
            entityConfig: entityConfig.id,
        }),
    );
    return { ...server, entityConfig, node };
}

async function input(node: RuntimeNode, payload: unknown) {
    const send = vi.fn();
    const done = vi.fn();
    const handler = node.listeners('input')[0] as (
        ...args: unknown[]
    ) => Promise<void>;
    await handler({ payload }, send, done);
    return { send, done };
}

describe('createValueEntityNode', () => {
    afterEach(closeAllNodes);

    it('handles input in get mode', async () => {
        const { entityConfig, node } = setup('get');
        vi.spyOn((entityConfig as any).state, 'getLastPayload').mockReturnValue(
            { state: 7 },
        );

        const { send, done } = await input(node, 'anything');

        expect(send).toHaveBeenCalledOnce();
        expect(done).toHaveBeenCalledExactlyOnceWith();
    });

    it('sends Set input through the integration from getIntegration', async () => {
        const integration = mock<InputEntityIntegration>({
            isConnected: true,
        });
        integration.waitForIntegration.mockResolvedValue(true);
        const getIntegration = vi.fn(() => integration);
        const { entityConfig, node } = setup(
            'set',
            createValueEntityNode(numberRule, { getIntegration }),
        );
        node.config.value = 'payload';
        node.config.valueType = 'msg';

        const { done } = await input(node, 5);

        expect(getIntegration).toHaveBeenCalledExactlyOnceWith(entityConfig);
        expect(integration.setStatus).toHaveBeenCalledOnce();
        expect(integration.updateValue).toHaveBeenCalledOnce();
        expect(integration.updateValue.mock.calls[0][0]).toBe(5);
        expect(done).toHaveBeenCalledExactlyOnceWith();
    });

    it('outputs value changes of the entity in listen mode', async () => {
        const { entityConfig, node } = setup('listen');

        entityConfig.emit(IntegrationEvent.ValueChange, 5, 3);

        await vi.waitFor(() => expect(node.send).toHaveBeenCalledOnce());
        expect(node.listeners('input')).toHaveLength(0);
    });

    it('stops listening when the node closes', async () => {
        const { entityConfig, node } = setup('listen');

        node.emit('close', false, vi.fn());

        expect(entityConfig.listenerCount(IntegrationEvent.ValueChange)).toBe(
            0,
        );
    });

    it('wires up nothing for an unknown mode', () => {
        const { entityConfig, node } = setup('unknown');

        expect(node.listeners('input')).toHaveLength(0);
        expect(entityConfig.listenerCount(IntegrationEvent.ValueChange)).toBe(
            0,
        );
    });
});
