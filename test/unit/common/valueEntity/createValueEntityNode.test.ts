import { afterEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { InputProperties } from '../../../../src/common/controllers/InputOutputController';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import { IntegrationEvent } from '../../../../src/common/integration/Integration';
import { createValueEntityNode } from '../../../../src/common/valueEntity/createValueEntityNode';
import ValueEntityController from '../../../../src/common/valueEntity/ValueEntityController';
import { valueRuleFamily } from '../../../../src/common/valueEntity/valueRuleFamily';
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
    mode: string | undefined,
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

    it('ignores invalid Set settings, hidden in the editor, in get mode', async () => {
        const { node } = setup('get');
        node.config.valueType = 'invalid';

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
            createValueEntityNode(valueRuleFamily(numberRule), {
                getIntegration,
            }),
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

    it("uses the node family's own Set, with the module's Get", async () => {
        const onSet = vi.fn();
        class OwnSetController extends ValueEntityController {
            protected async onSet({ done }: InputProperties) {
                onSet();
                done();
            }
        }
        const constructor = createValueEntityNode({
            inputs: numberRule.inputs,
            inputSchema: numberRule.inputSchema,
            createController: (options) => new OwnSetController(options),
        });
        const set = setup('set', constructor);
        const get = setup('get', constructor);
        vi.spyOn(
            (get.entityConfig as any).state,
            'getLastPayload',
        ).mockReturnValue({ state: null, attributes: { unit: 'W' } });
        get.node.config.outputProperties = [
            {
                property: 'state',
                propertyType: 'msg',
                value: '',
                valueType: 'value',
            },
            {
                property: 'attributes',
                propertyType: 'msg',
                value: '',
                valueType: 'attributes',
            },
        ];

        await input(set.node, 5);
        const { send } = await input(get.node, 'anything');

        expect(onSet).toHaveBeenCalledOnce();
        expect(send).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                state: null,
                attributes: { unit: 'W' },
            }),
        );
    });

    it('outputs the attributes of a value change in listen mode', async () => {
        const { entityConfig, node } = setup('listen');
        node.config.outputProperties = [
            {
                property: 'attributes',
                propertyType: 'msg',
                value: '',
                valueType: 'attributes',
            },
        ];

        entityConfig.emit(IntegrationEvent.ValueChange, true, false, {
            unit: 'W',
        });

        await vi.waitFor(() =>
            expect(node.send).toHaveBeenCalledExactlyOnceWith({
                attributes: { unit: 'W' },
            }),
        );
    });

    it('stops listening when the node closes', async () => {
        const { entityConfig, node } = setup('listen');

        node.emit('close', false, vi.fn());

        expect(entityConfig.listenerCount(IntegrationEvent.ValueChange)).toBe(
            0,
        );
    });

    it('treats a node saved without a mode as set', async () => {
        const integration = mock<InputEntityIntegration>({
            isConnected: true,
        });
        integration.waitForIntegration.mockResolvedValue(true);
        const { node } = setup(
            undefined,
            createValueEntityNode(valueRuleFamily(numberRule), {
                getIntegration: () => integration,
            }),
        );
        node.config.value = 'payload';
        node.config.valueType = 'msg';

        const { done } = await input(node, 5);

        expect(integration.updateValue).toHaveBeenCalledOnce();
        expect(integration.updateValue.mock.calls[0][0]).toBe(5);
        expect(done).toHaveBeenCalledExactlyOnceWith();
    });

    it('wires up nothing for an unknown mode', () => {
        const { entityConfig, node } = setup('unknown');

        expect(node.listeners('input')).toHaveLength(0);
        expect(entityConfig.listenerCount(IntegrationEvent.ValueChange)).toBe(
            0,
        );
    });
});
