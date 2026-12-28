import jsonata, { Expression } from 'jsonata';
import { NodeAPI, NodeContext } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import { NodeEvent } from '../../../../src/common/events/Events';
import InputService, {
    DataSource,
} from '../../../../src/common/services/InputService';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService, {
    ContextLocation,
} from '../../../../src/common/services/NodeRedContextService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import { RED, setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import Websocket from '../../../../src/homeAssistant/Websocket';
import { ActionNode, ActionNodeProperties } from '../../../../src/nodes/action';
import ActionController from '../../../../src/nodes/action/ActionController';
import { Queue } from '../../../../src/nodes/action/const';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';

describe('ActionController output properties', () => {
    const context = {
        id: '01M1F5Y2WKP5M0ADT1G2HV96CN',
        parent_id: null,
        user_id: 'ed5337e91ce5441a93f54814a2516816',
    };

    const cases: {
        name: string;
        response: { context?: typeof context; response?: { value: number } };
        results: { value: number } | undefined;
    }[] = [
        { name: 'context only', response: { context }, results: undefined },
        {
            name: 'context and service response data',
            response: { context, response: { value: 42 } },
            results: { value: 42 },
        },
        { name: 'empty response', response: {}, results: undefined },
    ];

    it.each(cases)(
        'exposes context without changing results for $name',
        async ({ response, results }) => {
            const nodeApi = mockDeep<NodeAPI>();
            nodeApi.util.prepareJSONataExpression.mockImplementation(
                (value) =>
                    jsonata(value) as ReturnType<
                        NodeAPI['util']['prepareJSONataExpression']
                    >,
            );
            nodeApi.util.evaluateJSONataExpression.mockImplementation(
                (expression, message, callback) => {
                    (expression as unknown as Expression)
                        .evaluate(message)
                        .then(
                            (value) => callback(null, value),
                            (error) => callback(error, undefined),
                        );
                },
            );
            setRED(nodeApi);

            const node = mock<ActionNode>();
            const on = vi.fn().mockReturnValue(node);
            Object.assign(node, { on });
            node.config = {
                id: 'action',
                name: 'Toggle switch',
                z: 'flow',
                type: 'api-call-service',
                version: 7,
                action: 'switch.toggle',
                data: '',
                dataType: TypedInputTypes.JSON,
                mergeContext: '',
                mustacheAltTags: false,
                queue: Queue.None,
                blockInputOverrides: true,
                outputProperties: [
                    ...[
                        'context',
                        'context.id',
                        'context.parent_id',
                        'context.user_id',
                    ].map((property) => ({
                        property: property.replace('.', '_'),
                        propertyType: ContextLocation.Msg,
                        value: `$outputData("context")${property.slice('context'.length)}`,
                        valueType: TypedInputTypes.JSONata,
                    })),
                    {
                        property: 'results',
                        propertyType: ContextLocation.Msg,
                        value: '',
                        valueType: TypedInputTypes.Results,
                    },
                ],
            };
            node.context.mockReturnValue(mockDeep<NodeContext>());

            const homeAssistant = mockDeep<HomeAssistant>({
                isConnected: true,
                websocket: mockDeep<Websocket>({ isConnected: true }),
            });
            homeAssistant.websocket.getStates.mockReturnValue({});
            homeAssistant.websocket.getServices.mockReturnValue({});
            homeAssistant.websocket.callService.mockResolvedValue(response);

            const inputService = mock<InputService<ActionNodeProperties>>();
            inputService.parse.mockReturnValue({
                action: {
                    key: 'action',
                    value: 'switch.toggle',
                    source: DataSource.Config,
                },
                target: {
                    key: 'target',
                    value: {},
                    source: DataSource.Message,
                },
            });
            const contextService = mock<NodeRedContextService>();
            contextService.set.mockImplementation(
                (value, _location, property, message) => {
                    if (message) (message as NodeMessage)[property] = value;
                },
            );
            const jsonataService = new JSONataService({ node });
            const typedInputService = new TypedInputService({
                nodeConfig: node.config,
                context: contextService,
                jsonata: jsonataService,
            });
            node.controller = new ActionController({
                node,
                homeAssistant,
                inputService,
                jsonataService,
                nodeRedContextService: contextService,
                typedInputService,
                status: mock<Status>(),
            });

            const handleInput = on.mock.calls.find(
                ([event]) => event === NodeEvent.Input,
            )?.[1] as (
                message: NodeMessage,
                send: NodeSend,
                done: NodeDone,
            ) => Promise<void>;
            const message: NodeMessage = { payload: {} };
            const send = vi.fn();
            const done = vi.fn();
            await handleInput(message, send, done);

            expect(homeAssistant.websocket.callService).toHaveBeenCalledWith(
                'switch',
                'toggle',
                undefined,
                {},
            );
            expect(message.context).toEqual(response.context);
            expect(message.context_id).toEqual(response.context?.id);
            expect(message.context_parent_id).toEqual(
                response.context?.parent_id,
            );
            expect(message.context_user_id).toEqual(response.context?.user_id);
            expect(message.results).toEqual(results);
            expect(send).toHaveBeenCalledWith(message);
            expect(done).toHaveBeenCalledWith();
        },
    );
});

describe('ActionController queue', () => {
    function setup(queue: Queue) {
        const node = mock<ActionNode>();
        const on = vi.fn().mockReturnValue(node);
        Object.assign(node, { on });
        node.config = {
            id: 'action',
            name: '',
            z: 'flow',
            type: 'api-call-service',
            version: 7,
            action: '',
            data: '',
            dataType: TypedInputTypes.JSON,
            mergeContext: '',
            mustacheAltTags: false,
            queue,
            blockInputOverrides: false,
            outputProperties: [],
        };
        node.context.mockReturnValue(mockDeep<NodeContext>());

        setRED(mockDeep<NodeAPI>());
        const connection = { isConnected: false };
        const homeAssistant = mockDeep<HomeAssistant>();
        Object.defineProperty(homeAssistant, 'isConnected', {
            get: () => connection.isConnected,
        });
        homeAssistant.websocket.getStates.mockReturnValue({});
        homeAssistant.websocket.getServices.mockReturnValue({});

        const inputService = mock<InputService<ActionNodeProperties>>();
        inputService.parse.mockImplementation((message) => ({
            action: {
                key: 'action',
                value: message.payload,
                source: DataSource.Message,
            },
            target: {
                key: 'target',
                value: {},
                source: DataSource.Message,
            },
        }));
        const controller = new ActionController({
            node,
            homeAssistant,
            inputService,
            jsonataService: mock<JSONataService>(),
            nodeRedContextService: mock<NodeRedContextService>(),
            typedInputService: mock<TypedInputService>(),
            status: mock<Status>(),
        });
        const handleInput = on.mock.calls.find(
            ([event]) => event === NodeEvent.Input,
        )?.[1] as (
            message: NodeMessage,
            send: NodeSend,
            done: NodeDone,
        ) => Promise<void>;

        return { connection, controller, handleInput, homeAssistant };
    }

    it.each([
        {
            queue: Queue.All,
            expected: ['light.turn_on', 'light.turn_off', 'light.toggle'],
        },
        { queue: Queue.First, expected: ['light.turn_on'] },
        { queue: Queue.Last, expected: ['light.toggle'] },
    ])(
        'sends stored messages in order with queue set to $queue',
        async ({ queue, expected }) => {
            const { connection, controller, handleInput, homeAssistant } =
                setup(queue);
            const { callService } = homeAssistant.websocket;
            const send = vi.fn();
            const done = vi.fn();

            for (const payload of [
                'light.turn_on',
                'light.turn_off',
                'light.toggle',
            ]) {
                await handleInput({ payload }, send, done);
            }
            expect(callService).not.toHaveBeenCalled();
            expect(send).not.toHaveBeenCalled();

            connection.isConnected = true;
            await controller.onClientReady();

            expect(
                callService.mock.calls.map(
                    ([domain, service]) => `${domain}.${service}`,
                ),
            ).toEqual(expected);
            expect(send.mock.calls.map(([message]) => message.payload)).toEqual(
                expected,
            );
            expect(done).toHaveBeenCalledTimes(expected.length);

            // The queue is empty, so another reconnect sends nothing
            await controller.onClientReady();
            expect(callService).toHaveBeenCalledTimes(expected.length);
        },
    );

    it('reports a failed call on its own message and sends the rest', async () => {
        const { connection, controller, handleInput, homeAssistant } = setup(
            Queue.All,
        );
        const { callService } = homeAssistant.websocket;
        callService.mockRejectedValueOnce({
            code: 'not_found',
            message: 'Service light.missing not found.',
        });
        const send = vi.fn();
        const failedDone = vi.fn();
        const done = vi.fn();
        await handleInput({ payload: 'light.missing' }, send, failedDone);
        await handleInput({ payload: 'light.turn_off' }, send, done);

        connection.isConnected = true;
        await controller.onClientReady();

        expect(failedDone).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        expect(send).toHaveBeenCalledExactlyOnceWith({
            payload: 'light.turn_off',
        });
        expect(done).toHaveBeenCalledExactlyOnceWith();
    });

    it('keeps unsent messages when the connection drops again', async () => {
        const { connection, controller, handleInput, homeAssistant } = setup(
            Queue.All,
        );
        const { callService } = homeAssistant.websocket;
        callService.mockImplementationOnce(async () => {
            connection.isConnected = false;
            throw Object.assign(new Error('Connection lost'), { code: 3 });
        });
        const send = vi.fn();
        const lostDone = vi.fn();
        const done = vi.fn();
        await handleInput({ payload: 'light.toggle' }, send, lostDone);
        await handleInput({ payload: 'light.turn_on' }, send, done);
        await handleInput({ payload: 'light.turn_off' }, send, done);

        connection.isConnected = true;
        await controller.onClientReady();

        expect(callService).toHaveBeenCalledOnce();
        expect(lostDone).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        expect(done).not.toHaveBeenCalled();

        connection.isConnected = true;
        await controller.onClientReady();

        // The interrupted call may have run, so it isn't sent again
        expect(callService.mock.calls.map(([, service]) => service)).toEqual([
            'toggle',
            'turn_on',
            'turn_off',
        ]);
        expect(done).toHaveBeenCalledTimes(2);
    });

    it('sends a message that arrives during the replay after the queued ones', async () => {
        const { connection, controller, handleInput, homeAssistant } = setup(
            Queue.All,
        );
        const { callService } = homeAssistant.websocket;
        const send = vi.fn();
        const done = vi.fn();
        callService.mockImplementationOnce(async () => {
            await handleInput({ payload: 'light.toggle' }, send, done);
            return {};
        });
        await handleInput({ payload: 'light.turn_on' }, send, done);
        await handleInput({ payload: 'light.turn_off' }, send, done);

        connection.isConnected = true;
        await controller.onClientReady();

        expect(callService.mock.calls.map(([, service]) => service)).toEqual([
            'turn_on',
            'turn_off',
            'toggle',
        ]);
        expect(done).toHaveBeenCalledTimes(3);
    });

    it.each([
        { queue: Queue.All, expected: ['turn_on', 'turn_off'] },
        { queue: Queue.First, expected: ['turn_on'] },
        { queue: Queue.Last, expected: ['turn_off'] },
    ])(
        'holds a message that arrives before the replay starts with queue set to $queue',
        async ({ queue, expected }) => {
            const { connection, controller, handleInput, homeAssistant } =
                setup(queue);
            const { callService } = homeAssistant.websocket;
            const send = vi.fn();
            const done = vi.fn();
            await handleInput({ payload: 'light.turn_on' }, send, done);

            expect(RED._).toHaveBeenCalledWith('ha-action.status.queued', {
                count: 1,
            });

            // Connected, but Home Assistant is still starting
            connection.isConnected = true;
            await handleInput({ payload: 'light.turn_off' }, send, done);
            expect(callService).not.toHaveBeenCalled();

            await controller.onClientReady();
            expect(
                callService.mock.calls.map(([, service]) => service),
            ).toEqual(expected);

            // Nothing is queued now, so messages are sent straight away
            await handleInput({ payload: 'light.toggle' }, send, done);
            expect(callService).toHaveBeenCalledTimes(expected.length + 1);
        },
    );
});
