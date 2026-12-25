import jsonata, { Expression } from 'jsonata';
import { NodeAPI, NodeContext } from 'node-red';
import selectn from 'selectn';
import { describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import InputError from '../../../../src/common/errors/InputError';
import { NodeEvent } from '../../../../src/common/events/Events';
import InputService, {
    DataSource,
} from '../../../../src/common/services/InputService';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import Websocket from '../../../../src/homeAssistant/Websocket';
import { ActionNode, ActionNodeProperties } from '../../../../src/nodes/action';
import ActionController from '../../../../src/nodes/action/ActionController';
import { Queue } from '../../../../src/nodes/action/const';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';

interface Options {
    config?: Partial<ActionNodeProperties>;
    message?: NodeMessage;
    flow?: Record<string, unknown>;
    global?: Record<string, unknown>;
    env?: Record<string, string>;
    services?: Record<string, any>;
    target?: Record<string, unknown>;
    connected?: boolean;
    /** Sends one message per action through the same controller. */
    actions?: string[];
}

async function run({
    config = {},
    message = { payload: {} },
    flow = {},
    global = {},
    env = {},
    services = {},
    target = {},
    connected = true,
    actions = ['light.turn_on'],
}: Options) {
    const nodeApi = mockDeep<NodeAPI>();
    nodeApi.util.prepareJSONataExpression.mockImplementation(
        (value) =>
            jsonata(value) as ReturnType<
                NodeAPI['util']['prepareJSONataExpression']
            >,
    );
    nodeApi.util.evaluateJSONataExpression.mockImplementation(
        (expression, msg, callback) => {
            (expression as unknown as Expression).evaluate(msg).then(
                (value) => callback(null, value),
                (error) => callback(error, undefined),
            );
        },
    );
    nodeApi.util.getMessageProperty.mockImplementation(
        (msg: any, property: string) => selectn(property, msg),
    );
    nodeApi.util.parseContextStore.mockImplementation((property: string) => ({
        key: property,
        store: undefined,
    }));
    setRED(nodeApi);

    const node = mock<ActionNode>();
    const on = vi.fn().mockReturnValue(node);
    Object.assign(node, { on });
    node.config = {
        id: 'action',
        name: 'action',
        z: 'flow',
        type: 'api-call-service',
        version: 8,
        action: 'light.turn_on',
        actionFields: {},
        data: '',
        dataType: TypedInputTypes.JSON,
        mergeContext: '',
        mustacheAltTags: false,
        queue: Queue.None,
        blockInputOverrides: false,
        outputProperties: [],
        ...config,
    };
    const ctx = mockDeep<NodeContext>();
    ctx.flow.get.mockImplementation((key: string) => flow[key]);
    ctx.global.get.mockImplementation((key: string) => global[key]);
    node.context.mockReturnValue(ctx);

    const homeAssistant = mockDeep<HomeAssistant>({
        isConnected: connected,
        websocket: mockDeep<Websocket>({ isConnected: connected }),
    });
    homeAssistant.websocket.getStates.mockReturnValue({});
    homeAssistant.websocket.getServices.mockReturnValue(services);
    homeAssistant.websocket.callService.mockResolvedValue({});

    const inputService = mock<InputService<ActionNodeProperties>>();
    let current = 0;
    inputService.parse.mockImplementation(() => ({
        action: {
            key: 'action',
            value: actions[current] ?? node.config.action,
            source: DataSource.Config,
        },
        target: { key: 'target', value: target, source: DataSource.Message },
    }));
    const contextService = mock<NodeRedContextService>();
    contextService.get.mockImplementation((location, property, msg) => {
        if (location === 'msg') return selectn(property, msg);
        return (location === 'flow' ? flow : global)[property];
    });
    contextService.getEnv.mockImplementation((property) => env[property]);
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
    const send = vi.fn();
    const done = vi.fn();
    for (current = 0; current < actions.length; current++) {
        await handleInput(message, send, done);
    }

    return {
        callService: homeAssistant.websocket.callService,
        translate: nodeApi._,
        node,
        done,
        send,
    };
}

const sentData = (callService: { mock: { calls: any[][] } }) =>
    callService.mock.calls[0]?.[2];

describe('ActionController action fields', () => {
    it('sends nothing extra when actionFields is empty', async () => {
        const { callService } = await run({
            config: { data: '{"brightness": 10}' },
        });
        expect(sentData(callService)).toEqual({ brightness: 10 });
    });

    it('sends data undefined when there are no fields or data', async () => {
        const { callService } = await run({});
        expect(sentData(callService)).toBeUndefined();
    });

    it('keeps fixed values in their real type', async () => {
        const { callService } = await run({
            config: {
                actionFields: {
                    brightness: { type: 'value', value: 80 },
                    flash: { type: 'value', value: false },
                    rgb_color: { type: 'value', value: [255, 0, 0] },
                    label: { type: 'value', value: '' },
                },
            },
        });
        expect(sentData(callService)).toEqual({
            brightness: 80,
            flash: false,
            rgb_color: [255, 0, 0],
            label: '',
        });
    });

    it('resolves each dynamic source without coercion', async () => {
        const { callService } = await run({
            message: { payload: { level: '42' } },
            flow: { f: 'flow-value' },
            global: { g: 7 },
            env: { E: 'env-value' },
            config: {
                actionFields: {
                    a: {
                        type: TypedInputTypes.Message,
                        value: 'payload.level',
                    },
                    b: { type: TypedInputTypes.Flow, value: 'f' },
                    c: { type: TypedInputTypes.Global, value: 'g' },
                    d: { type: TypedInputTypes.Enviroment, value: 'E' },
                    e: { type: TypedInputTypes.JSONata, value: '1 + 2' },
                },
            },
        });
        expect(sentData(callService)).toEqual({
            a: '42',
            b: 'flow-value',
            c: 7,
            d: 'env-value',
            e: 3,
        });
    });

    it('omits fields that resolve to undefined or null', async () => {
        const { callService } = await run({
            env: {},
            config: {
                actionFields: {
                    missing: { type: TypedInputTypes.Message, value: 'nope' },
                    unset: { type: TypedInputTypes.Enviroment, value: 'NOPE' },
                    empty: { type: TypedInputTypes.JSONata, value: '' },
                    nul: { type: TypedInputTypes.JSONata, value: 'null' },
                    kept: { type: 'value', value: '' },
                },
            },
        });
        expect(sentData(callService)).toEqual({ kept: '' });
    });

    it('keeps blockInputOverrides dropping only msg.payload.data', async () => {
        const { callService } = await run({
            message: { payload: { data: { a: 'payload' } } },
            config: {
                blockInputOverrides: true,
                actionFields: { a: { type: 'value', value: 'field' } },
            },
        });
        expect(sentData(callService)).toEqual({ a: 'field' });
    });

    it('treats field names with dots as literal keys', async () => {
        const { callService } = await run({
            config: {
                actionFields: { 'a.b': { type: 'value', value: 1 } },
            },
        });
        expect(sentData(callService)).toEqual({ 'a.b': 1 });
    });

    it('raises an input error for a failing JSONata field', async () => {
        const { callService, done } = await run({
            config: {
                actionFields: {
                    a: { type: TypedInputTypes.JSONata, value: '$$$ (' },
                },
            },
        });
        expect(callService).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(expect.any(Error));
    });

    describe('required fields', () => {
        const services = {
            light: {
                turn_on: {
                    fields: {
                        brightness: { required: true },
                        advanced: {
                            fields: { transition: { required: true } },
                        },
                        color: {},
                    },
                },
            },
        };

        it('warns, and still calls, when a required field is absent after the merge', async () => {
            const { callService, done, node } = await run({
                services,
                config: {
                    actionFields: { color: { type: 'value', value: 1 } },
                },
            });
            expect(callService).toHaveBeenCalled();
            expect(done).not.toHaveBeenCalledWith(expect.any(Error));
            expect(node.warn).toHaveBeenCalledTimes(2);
        });

        it('warns once per action and field, again for another action', async () => {
            const { node } = await run({
                services: {
                    light: {
                        turn_on: { fields: { brightness: { required: true } } },
                        turn_off: {
                            fields: { brightness: { required: true } },
                        },
                    },
                },
                actions: ['light.turn_on', 'light.turn_on', 'light.turn_off'],
            });
            expect(node.warn).toHaveBeenCalledTimes(2);
        });
    });

    it('moves an entity_id target into data once and warns once', async () => {
        const { callService, translate } = await run({
            services: { light: { turn_on: { fields: { entity_id: {} } } } },
            target: { entity_id: 'light.a' },
            actions: ['light.turn_on', 'light.turn_on'],
        });
        expect(callService.mock.calls.map((call) => call[2])).toEqual([
            { entity_id: 'light.a' },
            { entity_id: 'light.a' },
        ]);
        expect(
            translate.mock.calls.filter(
                ([key]) => key === 'ha-action.error.entity_id_target_data',
            ),
        ).toHaveLength(1);
    });

    it('queues values resolved from their own message', async () => {
        const { callService } = await run({
            connected: false,
            config: {
                queue: Queue.All,
                actionFields: { a: { type: 'value', value: 1 } },
            },
        });
        expect(callService).not.toHaveBeenCalled();
    });

    describe('read failures', () => {
        it('omits a source field that names no property', async () => {
            const { callService } = await run({
                config: {
                    actionFields: { level: { type: TypedInputTypes.Message } },
                } as Partial<ActionNodeProperties>,
            });

            expect(callService).toHaveBeenCalled();
            expect(sentData(callService)).toBeUndefined();
        });

        it('names what a read threw when it is not an error', async () => {
            const { translate } = await run({
                message: {
                    get f(): never {
                        // eslint-disable-next-line no-throw-literal -- what this test is about
                        throw 'read refused';
                    },
                } as unknown as NodeMessage,
                config: {
                    actionFields: {
                        level: { type: TypedInputTypes.Message, value: 'f' },
                    },
                },
            });

            expect(translate).toHaveBeenCalledWith(
                'ha-action.error.field_read_failed',
                { field: 'level', error: 'read refused' },
            );
        });

        it('turns a failing JSONata expression into an input error naming the field', async () => {
            const { callService, done, translate } = await run({
                config: {
                    actionFields: {
                        brightness: {
                            type: TypedInputTypes.JSONata,
                            value: '1 +',
                        },
                    },
                },
            });
            expect(callService).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(expect.any(InputError));
            expect(translate).toHaveBeenCalledWith(
                'ha-action.error.field_read_failed',
                expect.objectContaining({ field: 'brightness' }),
            );
        });

        it.each([
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
            TypedInputTypes.Enviroment,
        ])(
            'turns a failing %s read into an input error naming the field',
            async (type) => {
                const boom = {
                    get f() {
                        throw new Error('read failed');
                    },
                };
                const { callService, done, translate } = await run({
                    flow: boom,
                    global: boom,
                    env: boom,
                    message: boom as unknown as NodeMessage,
                    config: {
                        actionFields: {
                            level: { type, value: 'f' },
                        },
                    },
                });
                expect(callService).not.toHaveBeenCalled();
                expect(done).toHaveBeenCalledWith(expect.any(InputError));
                expect(translate).toHaveBeenCalledWith(
                    'ha-action.error.field_read_failed',
                    expect.objectContaining({ field: 'level' }),
                );
            },
        );
    });
});
