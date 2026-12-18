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
    inputService.parse.mockReturnValue({
        action: {
            key: 'action',
            value: node.config.action,
            source: DataSource.Config,
        },
        target: { key: 'target', value: target, source: DataSource.Message },
    });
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
    await handleInput(message, send, done);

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

    it('merges fields, data, mergeContext then msg.payload.data', async () => {
        const { callService } = await run({
            message: { payload: { data: { d: 'payload' } } },
            flow: { ctx: { c: 'ctx', d: 'ctx' } },
            config: {
                mergeContext: 'ctx',
                data: '{"b": "data", "c": "data", "d": "data"}',
                actionFields: {
                    a: { type: 'value', value: 'field' },
                    b: { type: 'value', value: 'field' },
                    c: { type: 'value', value: 'field' },
                    d: { type: 'value', value: 'field' },
                },
            },
        });
        expect(sentData(callService)).toEqual({
            a: 'field',
            b: 'data',
            c: 'ctx',
            d: 'payload',
        });
    });

    it('sends a value set on an unknown selector field, and msg still wins', async () => {
        const fields = {
            mystery: { type: 'value', value: { a: 1 } },
            other: { type: 'value', value: [1, 2] },
        };
        const sent = await run({ config: { actionFields: fields } });
        expect(sentData(sent.callService)).toEqual({
            mystery: { a: 1 },
            other: [1, 2],
        });
        const overridden = await run({
            message: { payload: { data: { mystery: 'msg' } } },
            config: { actionFields: fields },
        });
        expect(sentData(overridden.callService)).toEqual({
            mystery: 'msg',
            other: [1, 2],
        });
    });

    it.each([
        ['entity', 'entity_id', ['light.a'], ['light.msg']],
        ['text list', 'names', ['a', 'b'], ['msg']],
        ['select/combobox', 'effect', 'rainbow', 'msg-effect'],
        ['duration', 'delay', { hours: 1, minutes: 2 }, { seconds: 5 }],
        ['structured', 'extra', { a: { b: 1 } }, { c: [1] }],
    ])(
        'lets msg.payload.data win over a %s field',
        async (_name, key, fieldValue, msgValue) => {
            const fields = {
                [key]: { type: 'value', value: fieldValue },
                kept: { type: 'value', value: 'field' },
            };
            const fixed = await run({ config: { actionFields: fields } });
            expect(sentData(fixed.callService)).toEqual({
                [key]: fieldValue,
                kept: 'field',
            });
            const overridden = await run({
                message: { payload: { data: { [key]: msgValue } } },
                config: { actionFields: fields },
            });
            expect(sentData(overridden.callService)).toEqual({
                [key]: msgValue,
                kept: 'field',
            });
        },
    );

    it('overwrites whole top-level properties without deep merging', async () => {
        const { callService } = await run({
            config: {
                data: '{"color": {"b": 2}}',
                actionFields: {
                    color: { type: 'value', value: { a: 1, b: 1 } },
                },
            },
        });
        expect(sentData(callService)).toEqual({ color: { b: 2 } });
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

    it('runs the entity_id shim on the merged result', async () => {
        const services = {
            light: { turn_on: { fields: { entity_id: {} } } },
        };
        const withField = await run({
            services,
            target: { entity_id: 'light.a' },
            config: {
                actionFields: {
                    entity_id: { type: 'value', value: 'light.b' },
                },
            },
        });
        expect(sentData(withField.callService)).toEqual({
            entity_id: 'light.b',
        });
        expect(withField.callService.mock.calls[0][3].entity_id).toBe(
            'light.a',
        );

        const without = await run({
            services,
            target: { entity_id: 'light.a' },
        });
        expect(sentData(without.callService)).toEqual({
            entity_id: 'light.a',
        });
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

        it('sends play_media data given as media_content_id and type, with no `media` key', async () => {
            const { callService, done, node } = await run({
                services: {
                    light: {
                        turn_on: {
                            fields: {
                                media: {
                                    required: true,
                                    selector: { media: null },
                                },
                            },
                        },
                    },
                },
                config: {
                    data: '{"media_content_id":"media-source://media_source/local/a.mp3","media_content_type":"music"}',
                },
            });
            expect(done).not.toHaveBeenCalledWith(expect.any(Error));
            expect(sentData(callService)).toEqual({
                media_content_id: 'media-source://media_source/local/a.mp3',
                media_content_type: 'music',
            });
            expect(node.warn).toHaveBeenCalledTimes(1);
        });

        it('is satisfied by data and by section fields', async () => {
            const { callService } = await run({
                services,
                message: { payload: { data: { transition: 2 } } },
                config: {
                    actionFields: {
                        brightness: { type: 'value', value: 1 },
                    },
                },
            });
            expect(sentData(callService)).toEqual({
                brightness: 1,
                transition: 2,
            });
        });

        it('still sends stored entries for an unknown action', async () => {
            const { callService } = await run({
                services: {},
                config: {
                    actionFields: { color: { type: 'value', value: 1 } },
                },
            });
            expect(sentData(callService)).toEqual({ color: 1 });
        });

        it('is satisfied by a field the targets supply', async () => {
            const { callService } = await run({
                services: {
                    light: {
                        turn_on: { fields: { device_id: { required: true } } },
                    },
                },
                target: { device_id: 'dev1' },
            });
            expect(callService).toHaveBeenCalled();
        });

        it('checks required fields even with empty actionFields', async () => {
            const { callService, node } = await run({ services });
            expect(callService).toHaveBeenCalled();
            expect(node.warn).toHaveBeenCalledTimes(2);
        });

        it('is satisfied by the deprecated entity_id target shim', async () => {
            const { callService, done } = await run({
                services: {
                    light: {
                        turn_on: { fields: { entity_id: { required: true } } },
                    },
                },
                target: { entity_id: 'light.a' },
            });
            expect(done).not.toHaveBeenCalledWith(expect.any(Error));
            expect(sentData(callService)).toEqual({ entity_id: 'light.a' });
        });

        it('skips the check for an action Home Assistant does not know', async () => {
            const { callService, done } = await run({
                services: { switch: {} },
            });
            expect(done).not.toHaveBeenCalledWith(expect.any(Error));
            expect(callService).toHaveBeenCalled();
        });

        it('sends an included field the targets do not support', async () => {
            const { callService } = await run({
                services: {
                    light: {
                        turn_on: {
                            fields: {
                                flash: {
                                    filter: { supported_features: [4] },
                                },
                            },
                        },
                    },
                },
                target: { entity_id: 'light.a' },
                config: {
                    actionFields: {
                        flash: { type: 'value', value: 'short' },
                    },
                },
            });
            expect(sentData(callService)).toEqual({ flash: 'short' });
        });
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
