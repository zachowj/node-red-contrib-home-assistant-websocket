import { EventEmitter } from 'events';
import jsonata, { Expression } from 'jsonata';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import HomeAssistantError from '../../../../src/common/errors/HomeAssistantError';
import InputError from '../../../../src/common/errors/InputError';
import NoConnectionError from '../../../../src/common/errors/NoConnectionError';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import {
    ApiNode,
    ApiNodeProperties,
    inputs,
    inputSchema,
} from '../../../../src/nodes/api';
import ApiController from '../../../../src/nodes/api/ApiController';
import { ApiMethod, ApiProtocol } from '../../../../src/nodes/api/const';
import { NodeMessage } from '../../../../src/types/nodes';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';
import { sendInput } from '../../../helpers/controllerTestUtils';

setupControllerTestHarnessGlobals();

const RESULTS_TO_PAYLOAD = [
    {
        property: 'payload',
        propertyType: 'msg',
        value: '',
        valueType: 'results',
    },
] as ApiNodeProperties['outputProperties'];

function setup(config: Partial<ApiNodeProperties> = {}) {
    const node = Object.assign(new EventEmitter(), {
        id: 'api',
        config: {
            protocol: ApiProtocol.Http,
            method: ApiMethod.Get,
            path: '/api/states',
            data: '',
            dataType: TypedInputTypes.JSON,
            responseType: 'json',
            outputProperties: RESULTS_TO_PAYLOAD,
            ...config,
        },
        context: () => ({
            flow: { get: vi.fn() },
            global: { get: vi.fn() },
            get: vi.fn(),
        }),
        debug: vi.fn(),
    }) as unknown as ApiNode;

    const websocket = mock<WebsocketAPI>({ isConnected: true });
    websocket.send.mockResolvedValue({ ok: true } as never);
    const http = mock<HttpAPI>();
    for (const method of Object.values(ApiMethod)) {
        http[method].mockResolvedValue({ method } as never);
    }
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: http,
        eventBus: new EventEmitter(),
    });
    const status = mock<Status>();

    // eslint-disable-next-line no-new
    new ApiController({
        inputService: new InputService<ApiNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        node,
        status,
        ...createControllerDependencies(node, homeAssistant),
    });

    return {
        http,
        status,
        websocket,
        input: (message: NodeMessage = {}) => sendInput(node as any, message),
    };
}

describe('ApiController', () => {
    let harness: ReturnType<typeof setup>;

    beforeAll(() => {
        vi.mocked(RED.util.prepareJSONataExpression).mockImplementation(
            (value) =>
                jsonata(value) as ReturnType<
                    typeof RED.util.prepareJSONataExpression
                >,
        );
        vi.mocked(RED.util.evaluateJSONataExpression).mockImplementation(
            (expression, message, callback) => {
                (expression as unknown as Expression).evaluate(message).then(
                    (value) => callback!(null, value),
                    (error) => callback!(error, undefined),
                );
            },
        );
    });

    beforeEach(() => {
        harness = setup();
    });

    describe('HTTP', () => {
        it.each(Object.values(ApiMethod))(
            'calls %s with the path without /api/ and sets the results',
            async (method) => {
                harness = setup({ method });

                const { send, done } = await harness.input({ payload: 'in' });

                expect(harness.http[method]).toHaveBeenCalledWith(
                    'states',
                    undefined,
                    'json',
                );
                expect(send).toHaveBeenCalledWith({ payload: { method } });
                expect(done).toHaveBeenCalledWith();
                expect(harness.status.setSuccess).toHaveBeenCalledWith([
                    'ha-api.status.method_called',
                    { method: ApiProtocol.Http },
                ]);
            },
        );

        it.each([
            ['/api/states', 'states'],
            ['/states', 'states'],
            ['states', 'states'],
            ['/api/history/period', 'history/period'],
        ])('turns the path %s into %s', async (path, expected) => {
            harness = setup({ path });

            await harness.input();

            expect(harness.http.get.mock.calls[0][0]).toBe(expected);
        });

        it('renders a template in the path', async () => {
            harness = setup({ path: '/api/states/{{payload}}' });

            await harness.input({ payload: 'sun.sun' });

            expect(harness.http.get.mock.calls[0][0]).toBe('states/sun.sun');
        });

        it('sends JSON data with templates rendered from the message', async () => {
            harness = setup({
                method: ApiMethod.Post,
                path: '/api/services/light/turn_on',
                data: '{"entity_id": "{{payload}}"}',
            });

            await harness.input({ payload: 'light.kitchen' });

            expect(harness.http.post).toHaveBeenCalledWith(
                'services/light/turn_on',
                { entity_id: 'light.kitchen' },
                'json',
            );
        });

        it('evaluates JSONata data', async () => {
            harness = setup({
                method: ApiMethod.Post,
                path: '/api/events/my_event',
                data: '{"level": payload * 10}',
                dataType: TypedInputTypes.JSONata,
            });

            await harness.input({ payload: 3 });

            expect(harness.http.post).toHaveBeenCalledWith(
                'events/my_event',
                { level: 30 },
                'json',
            );
        });

        it('uses data from the message as it is', async () => {
            harness = setup({
                method: ApiMethod.Post,
                data: '{"from": "config"}',
            });

            await harness.input({
                payload: { data: { from: '{{message}}' } },
            });

            expect(harness.http.post.mock.calls[0][1]).toEqual({
                from: '{{message}}',
            });
        });

        it('passes the response type on', async () => {
            harness = setup({ path: '/api/camera_proxy/camera.door' });

            await harness.input({ payload: { responseType: 'arraybuffer' } });

            expect(harness.http.get).toHaveBeenCalledWith(
                'camera_proxy/camera.door',
                undefined,
                'arraybuffer',
            );
        });

        it.each(['', '/api/', '/'])(
            'asks for a path when it is %j',
            async (path) => {
                harness = setup({ path });

                const { send, done } = await harness.input();

                expect(harness.http.get).not.toHaveBeenCalled();
                expect(send).not.toHaveBeenCalled();
                expect(done).toHaveBeenCalledWith(expect.any(InputError));
                expect(done.mock.calls[0][0].message).toBe(
                    'ha-api.error.requires_path',
                );
            },
        );

        it('rejects a method from the message that is not allowed', async () => {
            const { done } = await harness.input({
                payload: { method: 'patch' },
            });

            expect(harness.http.get).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(expect.any(Error));
        });

        it('reports invalid JSON data and sends nothing', async () => {
            harness = setup({ method: ApiMethod.Post, data: '{not json' });

            const { send, done } = await harness.input();

            expect(harness.http.post).not.toHaveBeenCalled();
            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(expect.any(SyntaxError));
        });

        it('reports an error from Home Assistant and sends nothing', async () => {
            harness.http.get.mockRejectedValue(
                new HomeAssistantError({
                    code: 'not_found',
                    message: 'Entity not found.',
                }),
            );

            const { send, done } = await harness.input();

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(expect.any(HomeAssistantError));
            expect(harness.status.setFailed).toHaveBeenCalled();
        });
    });

    describe('websocket', () => {
        it('sends the data and sets the results', async () => {
            harness = setup({
                protocol: ApiProtocol.Websocket,
                data: '{"type": "config/area_registry/list"}',
            });

            const { send, done } = await harness.input();

            expect(harness.websocket.send).toHaveBeenCalledWith({
                type: 'config/area_registry/list',
            });
            expect(send).toHaveBeenCalledWith({ payload: { ok: true } });
            expect(done).toHaveBeenCalledWith();
            expect(harness.status.setSending).toHaveBeenCalled();
            expect(harness.status.setSuccess).toHaveBeenCalledWith([
                'ha-api.status.method_called',
                { method: ApiProtocol.Websocket },
            ]);
        });

        it.each([
            ['no data', undefined],
            ['text for data', 'ping'],
            ['data without a type', {}],
        ])('asks for a type with %s', async (_, data) => {
            const { done } = await harness.input({
                payload: { protocol: ApiProtocol.Websocket, data },
            });

            expect(harness.websocket.send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(
                expect.objectContaining({
                    message: 'ha-api.error.requires_type',
                }),
            );
        });

        it('reports an error from Home Assistant and sends nothing', async () => {
            harness = setup({
                protocol: ApiProtocol.Websocket,
                data: '{"type": "unknown"}',
            });
            harness.websocket.send.mockRejectedValue({
                code: 'unknown_command',
                message: 'Unknown command.',
            });

            const { send, done } = await harness.input();

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(expect.any(HomeAssistantError));
            expect(done.mock.calls[0][0].message).toContain('Unknown command.');
        });
    });

    it('fails without calling Home Assistant when not connected', async () => {
        Object.assign(harness.websocket, { isConnected: false });

        const { send, done } = await harness.input();

        expect(harness.http.get).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(expect.any(NoConnectionError));
    });
});
