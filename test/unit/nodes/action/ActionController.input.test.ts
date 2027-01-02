import { HassServiceTarget } from 'home-assistant-js-websocket';
import { NodeAPI, NodeContext } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import InputError from '../../../../src/common/errors/InputError';
import NoConnectionError from '../../../../src/common/errors/NoConnectionError';
import { NodeEvent } from '../../../../src/common/events/Events';
import InputService, {
    DataSource,
} from '../../../../src/common/services/InputService';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import upgradeNotices from '../../../../src/common/services/UpgradeNotices';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import { ActionNode, ActionNodeProperties } from '../../../../src/nodes/action';
import ActionController from '../../../../src/nodes/action/ActionController';
import { Queue } from '../../../../src/nodes/action/const';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';

interface Options {
    config?: Partial<ActionNodeProperties>;
    action?: string;
    actionSource?: DataSource;
    target?: HassServiceTarget;
    connected?: boolean;
    services?: Record<string, unknown>;
    flowContext?: Record<string, unknown>;
    globalContext?: Record<string, unknown>;
}

function setup({
    config = {},
    action = 'light.turn_on',
    actionSource = DataSource.Config,
    target = {},
    connected = true,
    services = {},
    flowContext = {},
    globalContext = {},
}: Options = {}) {
    const nodeApi = mockDeep<NodeAPI>();
    nodeApi._.mockImplementation((key: string, params?: object) =>
        params ? `${key} ${JSON.stringify(params)}` : key,
    );
    setRED(nodeApi);

    const node = mock<ActionNode>();
    const on = vi.fn().mockReturnValue(node);
    Object.assign(node, { on });
    node.config = {
        id: 'action',
        name: '',
        z: 'flow',
        type: 'api-call-service',
        version: 7,
        action,
        data: '',
        dataType: TypedInputTypes.JSON,
        mergeContext: '',
        mustacheAltTags: false,
        queue: Queue.None,
        blockInputOverrides: false,
        outputProperties: [],
        ...config,
    };
    const nodeContext = mockDeep<NodeContext>();
    nodeContext.flow.get.mockImplementation(
        ((key: string) => flowContext[key]) as NodeContext['flow']['get'],
    );
    nodeContext.global.get.mockImplementation(
        ((key: string) => globalContext[key]) as NodeContext['global']['get'],
    );
    node.context.mockReturnValue(nodeContext);

    const homeAssistant = mockDeep<HomeAssistant>();
    Object.defineProperty(homeAssistant, 'isConnected', { value: connected });
    Object.defineProperty(homeAssistant.websocket, 'isConnected', {
        value: connected,
    });
    homeAssistant.websocket.getServices.mockReturnValue(services as never);

    const inputService = mock<InputService<ActionNodeProperties>>();
    inputService.parse.mockReturnValue({
        action: { key: 'action', value: action, source: actionSource },
        target: { key: 'target', value: target, source: DataSource.Message },
    });
    const jsonataService = mock<JSONataService>();
    const status = mock<Status>();
    node.controller = new ActionController({
        node,
        homeAssistant,
        inputService,
        jsonataService,
        nodeRedContextService: mock<NodeRedContextService>(),
        typedInputService: mock<TypedInputService>(),
        status,
    });
    const handleInput = on.mock.calls.find(
        ([event]) => event === NodeEvent.Input,
    )?.[1] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;

    const send = vi.fn();
    const done = vi.fn();
    const input = (message: NodeMessage = { payload: {} }) =>
        handleInput(message, send, done);

    return {
        callService: homeAssistant.websocket.callService,
        done,
        input,
        jsonataService,
        node,
        nodeApi,
        send,
        status,
    };
}

describe('ActionController input errors', () => {
    it('fails without calling the action when not connected and nothing is queued', async () => {
        const { callService, done, input, send, status } = setup({
            connected: false,
        });

        await input();

        expect(callService).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledExactlyOnceWith(
            expect.any(NoConnectionError),
        );
        expect(status.setFailed).toHaveBeenCalledWith(
            'home-assistant.status.no_connection',
        );
    });

    it.each(['light', 'light.', '.turn_on', ''])(
        'fails on the action %j',
        async (action) => {
            const { callService, done, input } = setup({ action });

            await input();

            expect(callService).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.any(InputError),
            );
            expect(done.mock.calls[0][0].message).toBe(
                `ha-action.error.invalid_action_format ${JSON.stringify({ action })}`,
            );
        },
    );

    it('calls an action named in any case by its lowercase name', async () => {
        const { callService, input } = setup({ action: 'Light.Turn_ON' });

        await input();

        expect(callService).toHaveBeenCalledExactlyOnceWith(
            'light',
            'turn_on',
            undefined,
            {},
        );
    });

    it('fails on invalid JSON data', async () => {
        const { callService, done, input } = setup({
            config: { data: '{"brightness": }' },
        });

        await input();

        expect(callService).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(InputError));
        expect(done.mock.calls[0][0].message).toBe(
            `ha-action.error.invalid_json ${JSON.stringify({ json: '{"brightness": }' })}`,
        );
    });

    it('fails when Home Assistant rejects the call', async () => {
        const { callService, done, input, send } = setup();
        callService.mockRejectedValue({
            code: 'not_found',
            message: 'Action light.turn_on not found.',
        });

        await input();

        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        expect(done.mock.calls[0][0].message).toContain(
            'Action light.turn_on not found.',
        );
    });
});

describe('ActionController action', () => {
    it('renders a template in the configured action', async () => {
        const { callService, input } = setup({ action: 'light.{{payload}}' });

        await input({ payload: 'TURN_OFF' });

        expect(callService).toHaveBeenCalledWith(
            'light',
            'turn_off',
            undefined,
            {},
        );
    });

    it('does not render a template in an action from the message', async () => {
        const { callService, input } = setup({
            action: 'light.{{payload}}',
            actionSource: DataSource.Message,
        });

        await input({ payload: 'turn_off' });

        expect(callService).toHaveBeenCalledWith(
            'light',
            '{{payload}}',
            undefined,
            {},
        );
    });
});

describe('ActionController entity_id in the target', () => {
    const services = {
        homeassistant: { reload_config_entry: { fields: { entity_id: {} } } },
        light: { turn_on: { fields: {} } },
    };

    // TODO: Remove in version 2.0
    it('moves it to the data when the action has an entity_id field, and warns once', async () => {
        const { callService, input, node } = setup({
            action: 'homeassistant.reload_config_entry',
            target: { entity_id: 'light.kitchen' },
            services,
        });

        await input();
        await input();

        expect(callService).toHaveBeenNthCalledWith(
            2,
            'homeassistant',
            'reload_config_entry',
            { entity_id: 'light.kitchen' },
            {},
        );
        expect(node.warn).toHaveBeenCalledExactlyOnceWith(
            'ha-action.warning.entity_id_target_deprecated',
        );
    });

    // TODO: Remove in version 2.0
    it.each([
        {
            name: 'a message target that is moved to the data',
            target: { entity_id: 'light.kitchen' },
            configured: undefined,
            listed: true,
        },
        {
            name: 'an entity_id sent in the data',
            target: {},
            payload: { data: { entity_id: 'light.kitchen' } },
            configured: undefined,
            listed: false,
        },
        // The periodic issue check already lists these
        {
            name: 'a configured target',
            target: {},
            configured: ['light.kitchen'],
            listed: false,
        },
    ])(
        'lists the node in the sidebar for $name: $listed',
        async ({ target, payload = {}, configured, listed }) => {
            const record = vi
                .spyOn(upgradeNotices, 'recordInput')
                .mockResolvedValue();
            const { input, node } = setup({
                action: 'homeassistant.reload_config_entry',
                config: { entityId: configured },
                target,
                services,
            });

            await input({ payload });
            await input({ payload });

            // Each time, so that a dismissed entry comes back
            const call = [node, 'input-action-entity-id-target'];
            expect(record.mock.calls).toEqual(listed ? [call, call] : []);
            record.mockRestore();
        },
    );

    it.each([
        {
            name: 'the data already has one',
            action: 'homeassistant.reload_config_entry',
            target: { entity_id: 'light.kitchen' },
            payload: { data: { entity_id: 'light.hall' } },
            data: { entity_id: 'light.hall' },
        },
        {
            name: 'the action has no entity_id field',
            action: 'light.turn_on',
            target: { entity_id: 'light.kitchen' },
            payload: {},
            data: undefined,
        },
        {
            name: 'it is a list',
            action: 'homeassistant.reload_config_entry',
            target: { entity_id: ['light.kitchen'] },
            payload: {},
            data: undefined,
        },
    ])(
        'leaves it in the target when $name',
        async ({ action, target, payload, data }) => {
            const { callService, input, node } = setup({
                action,
                target,
                services,
            });

            await input({ payload });

            expect(callService).toHaveBeenCalledWith(
                ...action.split('.'),
                data,
                target,
            );
            expect(node.warn).not.toHaveBeenCalled();
        },
    );
});

describe('ActionController data', () => {
    it('renders templates in JSON data', async () => {
        const { callService, input } = setup({
            config: { data: '{"brightness": {{payload.level}}}' },
        });

        await input({ payload: { level: 50 } });

        expect(callService).toHaveBeenCalledWith(
            'light',
            'turn_on',
            { brightness: 50 },
            {},
        );
    });

    it('renders alternative template tags in JSON data', async () => {
        const { callService, input } = setup({
            config: {
                data: '{"name": "<%payload.name%>"}',
                mustacheAltTags: true,
            },
        });

        await input({ payload: { name: 'Kitchen' } });

        expect(callService).toHaveBeenCalledWith(
            'light',
            'turn_on',
            { name: 'Kitchen' },
            {},
        );
    });

    it('evaluates JSONata data with the message', async () => {
        const { callService, input, jsonataService } = setup({
            config: {
                data: '{"brightness": payload * 2}',
                dataType: TypedInputTypes.JSONata,
            },
        });
        jsonataService.evaluate.mockResolvedValue({ brightness: 100 });
        const message = { payload: 50 };

        await input(message);

        expect(jsonataService.evaluate).toHaveBeenCalledWith(
            '{"brightness": payload * 2}',
            { message },
        );
        expect(callService).toHaveBeenCalledWith(
            'light',
            'turn_on',
            { brightness: 100 },
            {},
        );
    });

    it('merges config, global, flow and message data with the last winning', async () => {
        const { callService, input } = setup({
            config: {
                data: '{"a": "config", "b": "config", "c": "config", "d": "config"}',
                mergeContext: 'lightData',
            },
            globalContext: {
                lightData: { b: 'global', c: 'global', d: 'global' },
            },
            flowContext: { lightData: { c: 'flow', d: 'flow' } },
        });

        await input({ payload: { data: { d: 'message' } } });

        expect(callService).toHaveBeenCalledWith(
            'light',
            'turn_on',
            { a: 'config', b: 'global', c: 'flow', d: 'message' },
            {},
        );
    });

    it('leaves out message data when input overrides are blocked', async () => {
        const { callService, input } = setup({
            config: {
                data: '{"a": "config"}',
                mergeContext: 'lightData',
                blockInputOverrides: true,
            },
            flowContext: { lightData: { b: 'flow' } },
        });

        await input({ payload: { data: { a: 'message', c: 'message' } } });

        expect(callService).toHaveBeenCalledWith(
            'light',
            'turn_on',
            { a: 'config', b: 'flow' },
            {},
        );
    });

    it.each([
        { name: 'a string', value: 'on' },
        { name: 'a list', value: ['on'] },
        { name: 'null', value: null },
        { name: 'not set', value: undefined },
    ])('ignores context data that is $name', async ({ value }) => {
        const { callService, input } = setup({
            config: { mergeContext: 'lightData' },
            globalContext: { lightData: value },
            flowContext: { lightData: value },
        });

        await input();

        expect(callService).toHaveBeenCalledWith(
            'light',
            'turn_on',
            undefined,
            {},
        );
    });
});

describe('ActionController configured target', () => {
    // eslint-disable-next-line no-template-curly-in-string
    const lightVar = '${KITCHEN_LIGHT}';
    // eslint-disable-next-line no-template-curly-in-string
    const areaVar = '${KITCHEN_AREA}';

    it('reads environment variables and renders templates', async () => {
        const { callService, input, nodeApi } = setup({
            config: {
                entityId: [lightVar, 'light.{{payload}}'],
                areaId: [areaVar],
            },
        });
        nodeApi.util.evaluateNodeProperty.mockImplementation(
            (value) =>
                ({ [lightVar]: 'light.kitchen', [areaVar]: 'kitchen' })[value],
        );

        await input({ payload: 'hall' });

        expect(callService).toHaveBeenCalledWith(
            'light',
            'turn_on',
            undefined,
            {
                entity_id: ['light.kitchen', 'light.hall'],
                area_id: 'kitchen',
            },
        );
        expect(nodeApi.util.evaluateNodeProperty).toHaveBeenCalledWith(
            lightVar,
            'env',
            expect.anything(),
            { payload: 'hall' },
        );
    });
});
