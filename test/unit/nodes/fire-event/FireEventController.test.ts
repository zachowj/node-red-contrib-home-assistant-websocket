import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import HomeAssistantError from '../../../../src/common/errors/HomeAssistantError';
import NoConnectionError from '../../../../src/common/errors/NoConnectionError';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import {
    FireEventNode,
    inputs,
    inputSchema,
} from '../../../../src/nodes/fire-event';
import FireEventController from '../../../../src/nodes/fire-event/FireEventController';
import { NodeMessage } from '../../../../src/types/nodes';
import {
    FakeOutputNode,
    setupOutputPropertiesRed,
} from '../../../helpers/outputPropertiesHarness';

function createFireEvent(
    config: Record<string, unknown> = {},
    { connected = true } = {},
) {
    const node = new FakeOutputNode({
        name: 'fire event',
        server: 'server_1',
        version: 0,
        event: 'test_event',
        data: '',
        dataType: TypedInputTypes.JSON,
        ...config,
    });
    const websocket = mock<WebsocketAPI>({ isConnected: connected });
    websocket.send.mockResolvedValue(undefined as never);
    websocket.getState.mockImplementation((entityId: string) =>
        entityId === 'sensor.room'
            ? ({ entity_id: 'sensor.room', state: '21' } as any)
            : undefined,
    );
    const homeAssistant = mock<HomeAssistant>({ websocket });
    const status = mock<Status>();
    // eslint-disable-next-line no-new
    new FireEventController({
        ...createControllerDependencies(node as any, homeAssistant),
        inputService: new InputService({
            inputs,
            nodeConfig: node.config as any,
            schema: inputSchema,
        }),
        node: node as unknown as FireEventNode,
        status,
    });

    return { node, status, websocket };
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

function firedEvent(
    websocket: ReturnType<typeof createFireEvent>['websocket'],
) {
    expect(websocket.send).toHaveBeenCalledOnce();
    return websocket.send.mock.calls[0][0];
}

describe('FireEventController', function () {
    beforeAll(function () {
        setupOutputPropertiesRed();
        vi.mocked(RED._).mockImplementation((key: string) => key);
    });

    describe('event type', function () {
        it('fires the configured event and passes the message on', async function () {
            const { node, status, websocket } = createFireEvent();
            const message = { payload: 'hello' };

            const { send, done } = await sendInput(node, message);

            expect(firedEvent(websocket)).toEqual({
                type: 'fire_event',
                event_type: 'test_event',
                event_data: undefined,
            });
            expect(status.setSending).toHaveBeenCalledOnce();
            expect(status.setSuccess).toHaveBeenCalledWith('test_event');
            expect(send).toHaveBeenCalledExactlyOnceWith(message);
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it('renders templates in the configured event', async function () {
            const { node, websocket } = createFireEvent({
                event: '{{payload.kind}}_{{flow.room}}_{{entity.sensor.room}}',
            });
            node.flowStore.set('room', 'lounge');

            await sendInput(node, { payload: { kind: 'motion' } });

            expect(firedEvent(websocket).event_type).toBe('motion_lounge_21');
        });

        it('uses msg.payload.event as it is, without templates', async function () {
            const { node, websocket } = createFireEvent();

            await sendInput(node, {
                kind: 'motion',
                payload: { event: '{{kind}}_event' },
            });

            expect(firedEvent(websocket).event_type).toBe('{{kind}}_event');
        });
    });

    describe('event data', function () {
        it('parses configured JSON', async function () {
            const { node, websocket } = createFireEvent({
                data: '{"a": 1, "b": [true]}',
            });

            await sendInput(node, {});

            expect(firedEvent(websocket).event_data).toEqual({
                a: 1,
                b: [true],
            });
        });

        it('renders templates in configured JSON before parsing it', async function () {
            const { node, websocket } = createFireEvent({
                data: '{"room": "{{flow.room}}", "temp": {{entity.sensor.room}}, "v": "{{payload}}"}',
            });
            node.flowStore.set('room', 'lounge');

            await sendInput(node, { payload: 'x' });

            expect(firedEvent(websocket).event_data).toEqual({
                room: 'lounge',
                temp: 21,
                v: 'x',
            });
        });

        it('evaluates configured JSONata against the message', async function () {
            const { node, websocket } = createFireEvent({
                data: '{"double": payload * 2, "topic": topic}',
                dataType: TypedInputTypes.JSONata,
            });

            await sendInput(node, { payload: 21, topic: 't' });

            expect(firedEvent(websocket).event_data).toEqual({
                double: 42,
                topic: 't',
            });
        });

        it('msg.payload.dataType changes how configured data is read', async function () {
            const { node, websocket } = createFireEvent({
                data: '{"double": payload.n * 2}',
            });

            await sendInput(node, {
                payload: { n: 2, dataType: TypedInputTypes.JSONata },
            });

            expect(firedEvent(websocket).event_data).toEqual({ double: 4 });
        });

        it('sends configured data that is not valid JSON as a string', async function () {
            const { node, websocket } = createFireEvent({
                data: 'just {{payload}}',
            });

            await sendInput(node, { payload: 'text' });

            expect(firedEvent(websocket).event_data).toBe('just text');
        });

        it.each([
            ['an object', { text: '{{payload}}' }],
            ['a string', '{{payload}}'],
        ])(
            'uses msg.payload.data as it is when it is %s',
            async function (_name, data) {
                const { node, websocket } = createFireEvent({
                    data: '{"from": "config"}',
                });

                await sendInput(node, {
                    payload: { data, dataType: TypedInputTypes.JSONata },
                });

                expect(firedEvent(websocket).event_data).toEqual(data);
            },
        );
    });

    describe('failures', function () {
        it('fails without sending when Home Assistant is not connected', async function () {
            const { node, status, websocket } = createFireEvent(
                {},
                { connected: false },
            );

            const { send, done } = await sendInput(node, {});

            expect(websocket.send).not.toHaveBeenCalled();
            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.any(NoConnectionError),
            );
            expect(status.setFailed).toHaveBeenCalledOnce();
        });

        it('fails an invalid msg.payload.event without sending', async function () {
            const { node, websocket } = createFireEvent();

            const { send, done } = await sendInput(node, {
                payload: { event: '' },
            });

            expect(websocket.send).not.toHaveBeenCalled();
            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        });

        it('fails invalid configured JSONata without sending', async function () {
            const { node, websocket } = createFireEvent({
                data: '{"a": ',
                dataType: TypedInputTypes.JSONata,
            });

            const { send, done } = await sendInput(node, {});

            expect(websocket.send).not.toHaveBeenCalled();
            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        });

        it('passes a send error to done', async function () {
            const { node, status, websocket } = createFireEvent();
            const error = new Error('send failed');
            websocket.send.mockRejectedValue(error);

            const { send, done } = await sendInput(node, {});

            expect(send).not.toHaveBeenCalled();
            expect(status.setFailed).toHaveBeenCalledOnce();
            expect(done).toHaveBeenCalledExactlyOnceWith(error);
        });

        it('passes a Home Assistant error to done', async function () {
            const { node, status, websocket } = createFireEvent();
            websocket.send.mockRejectedValue({
                code: 'unauthorized',
                message: 'Unauthorized',
            });

            const { send, done } = await sendInput(node, {});

            expect(send).not.toHaveBeenCalled();
            expect(status.setSending).toHaveBeenCalledOnce();
            expect(status.setFailed).toHaveBeenCalledOnce();
            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.any(HomeAssistantError),
            );
        });
    });
});
