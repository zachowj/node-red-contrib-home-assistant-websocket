import { afterEach, describe, expect, it, vi } from 'vitest';

import { NO_VERSION } from '../../src/const';
import { ClientEvent, ClientState } from '../../src/homeAssistant/Websocket';
import binarySensorNode from '../../src/nodes/binary-sensor';
import sensorNode from '../../src/nodes/sensor';
import {
    buildNode,
    closeAllNodes,
    createEntityConfig,
    createServer,
    fixtureConfig,
    RuntimeNode,
    setupNodeHarnessGlobals,
} from '../helpers/nodeHarness';

setupNodeHarnessGlobals();

// Stored values outlive a test, so each gets its own entity
let entities = 0;

const SENT_DATA = [
    { property: 'payload', propertyType: 'msg', value: '', valueType: 'data' },
];

const TYPES = [
    { name: 'sensor', constructor: sensorNode },
    { name: 'binary-sensor', constructor: binarySensorNode },
] as const;

async function input(node: RuntimeNode, msg: Record<string, unknown>) {
    const send = vi.fn();
    const done = vi.fn();
    const handler = node.listeners('input')[0] as (
        ...args: unknown[]
    ) => Promise<void>;
    await handler(msg, send, done);
    return { send, done, msg };
}

describe.each(TYPES)('$name value entity', ({ name, constructor }) => {
    afterEach(closeAllNodes);

    function setup({
        entityId = `entity-${++entities}`,
        resend = false,
        set = {},
        get = {},
        expose = false,
    }: {
        entityId?: string;
        resend?: boolean;
        set?: Record<string, unknown>;
        get?: Record<string, unknown>;
        expose?: boolean;
    } = {}) {
        const server = createServer();
        // The switch's events, as Home Assistant sends them
        const subscribe = vi
            .spyOn(server.websocket, 'subscribeMessage')
            .mockResolvedValue(async () => {});
        const exposeAs = expose
            ? createEntityConfig('sensor', 'sensor-expose', {
                  id: `${entityId}-expose`,
              })
            : undefined;
        const entityConfig = createEntityConfig('sensor', `${name}-entity`, {
            id: entityId,
            resend,
        });
        const node = (
            fixture: 'get' | 'listen',
            id: string,
            overrides: Record<string, unknown>,
        ) =>
            buildNode(
                constructor,
                fixtureConfig('sensor', `${name}-${fixture}`, {
                    id,
                    entityConfig: entityConfig.id,
                    ...overrides,
                }),
            );
        return {
            ...server,
            entityConfig,
            setNode: node('get', `${entityId}-set`, {
                mode: 'set',
                inputOverride: 'allow',
                outputProperties: [],
                ...set,
            }),
            getNode: node('get', `${entityId}-get`, get),
            listenNode: node('listen', `${entityId}-listen`, {
                exposeAsEntityConfig: exposeAs?.id ?? '',
            }),
            disconnect() {
                server.websocket.connectionState = ClientState.Disconnected;
                server.websocket.integrationVersion = NO_VERSION;
                server.eventBus.emit(ClientEvent.Close);
            },
            // Connected, the integration still to load
            connect() {
                server.websocket.connectionState = ClientState.Connected;
            },
            loadIntegration(version = '5.1.0') {
                server.websocket.integrationVersion = version;
                server.eventBus.emit(ClientEvent.Integration, 'loaded');
            },
            /** The messages sent to Home Assistant of one type */
            sent(type: 'nodered/discovery' | 'nodered/entity') {
                return vi
                    .mocked(server.websocket.send)
                    .mock.calls.map(([message]) => message as any)
                    .filter((message) => message.type === type);
            },
            async toggleSwitch(state: boolean) {
                await vi.waitFor(() => expect(subscribe).toHaveBeenCalled());
                subscribe.mock.calls[0][0]({
                    type: 'state_changed',
                    state,
                } as never);
                await vi.waitFor(() =>
                    expect((exposeAs as any).state.isEnabled()).toBe(state),
                );
            },
        };
    }

    async function read(getNode: RuntimeNode) {
        const { send, done, msg } = await input(getNode, { topic: 'kept' });
        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(send).toHaveBeenCalledExactlyOnceWith(msg);
        return msg;
    }

    // Listen sends after Set is done with it
    async function heard(listenNode: RuntimeNode, times = 1) {
        await vi.waitFor(() =>
            expect(listenNode.send).toHaveBeenCalledTimes(times),
        );
        return listenNode.send.mock.calls[times - 1][0];
    }

    it('fires Listen on every Set, changed or not', async () => {
        const { setNode, listenNode } = setup();
        const payload = { state: 'on', attributes: { Battery: 50 } };

        await input(setNode, { payload });

        expect(await heard(listenNode)).toEqual({
            payload: 'on',
            previousValue: undefined,
            attributes: { battery: 50 },
        });

        await input(setNode, { payload });

        expect(await heard(listenNode, 2)).toEqual({
            payload: 'on',
            previousValue: 'on',
            attributes: { battery: 50 },
        });
        expect(listenNode.listeners('input')).toHaveLength(0);
    });

    it('does not fire Listen on an Available-only Set', async () => {
        const { setNode, listenNode } = setup({
            set: { state: 'absent' },
        });
        await input(setNode, { payload: { state: 'on' } });
        await heard(listenNode);

        await input(setNode, { payload: { available: false } });
        await input(setNode, { payload: { state: 'off' } });

        // The next call is the state Set's: the one between sent nothing
        expect(await heard(listenNode, 2)).toMatchObject({
            payload: 'off',
            previousValue: 'on',
        });
    });

    it('gives Listen the stored state with an attribute-only Set', async () => {
        const { setNode, listenNode } = setup({
            set: { state: 'absent' },
        });
        await input(setNode, { payload: { state: 'on' } });
        await heard(listenNode);

        await input(setNode, { payload: { attributes: { a: 1 } } });

        expect(await heard(listenNode, 2)).toEqual({
            payload: 'on',
            previousValue: 'on',
            attributes: { a: 1 },
        });
    });

    it('gives Listen boolean and null states as such', async () => {
        // Home Assistant's "unknown" comes from the node's config
        const { setNode, listenNode } = setup({
            set: { state: 'payload.value', stateType: 'msg' },
        });

        await input(setNode, { payload: { value: false } });
        expect(await heard(listenNode)).toMatchObject({ payload: false });

        await input(setNode, { payload: { value: null } });
        expect(await heard(listenNode, 2)).toMatchObject({
            payload: null,
            previousValue: false,
        });

        await input(setNode, { payload: { value: true } });
        expect(await heard(listenNode, 3)).toMatchObject({
            payload: true,
            previousValue: null,
        });
    });

    it('fires nothing for a Set that Home Assistant rejects', async () => {
        const { setNode, listenNode, websocket } = setup();
        await input(setNode, { payload: { state: 'on' } });
        await heard(listenNode);
        vi.mocked(websocket.send).mockRejectedValueOnce({
            code: 'invalid_format',
            message: 'rejected',
        });

        await input(setNode, { payload: { state: 'bad' } });
        await input(setNode, { payload: { state: 'off' } });

        expect(await heard(listenNode, 2)).toMatchObject({
            payload: 'off',
            previousValue: 'on',
        });
    });

    it('turns Listen off and on with its expose-as switch', async () => {
        const { setNode, listenNode, toggleSwitch } = setup({ expose: true });

        await toggleSwitch(false);
        await input(setNode, { payload: { state: 'on' } });
        await toggleSwitch(true);
        await input(setNode, { payload: { state: 'off' } });

        expect(await heard(listenNode)).toMatchObject({ payload: 'off' });
        expect(listenNode.send).toHaveBeenCalledOnce();
    });

    it('gets the state and attributes last set, passing the message on', async () => {
        const { setNode, getNode } = setup();

        await input(setNode, {
            payload: { state: 'on', attributes: { Battery: 50 } },
        });

        expect(await read(getNode)).toEqual({
            topic: 'kept',
            payload: 'on',
            previousValue: undefined,
            attributes: { battery: 50 },
        });
    });

    it('stores the value with resend off, partial sets keeping the rest', async () => {
        const entityId = `entity-${++entities}`;
        // Configured values that resolve to nothing, so they can be left out
        const partial = {
            state: 'absent',
            available: 'absent',
            availableType: 'msg',
        };
        const first = setup({ entityId, set: partial });
        await input(first.setNode, {
            payload: { state: 'on', attributes: { a: 1 }, available: false },
        });
        await input(first.setNode, { payload: { attributes: { a: 2 } } });

        expect(await read(first.getNode)).toMatchObject({
            payload: 'on',
            attributes: { a: 2 },
        });

        await input(first.setNode, { payload: { state: 'off' } });

        expect(await read(first.getNode)).toMatchObject({
            payload: 'off',
            attributes: { a: 2 },
        });

        // Turning resend on shows all that was stored, available included
        await closeAllNodes();
        const { websocket } = setup({ entityId, resend: true });
        await vi.waitFor(() =>
            expect(websocket.send).toHaveBeenCalledWith(
                expect.objectContaining({
                    type: 'nodered/discovery',
                    state: 'off',
                    attributes: { a: 2 },
                    available: false,
                }),
            ),
        );
    });

    it('stores nothing that Home Assistant rejects', async () => {
        const { setNode, getNode, websocket } = setup();
        await input(setNode, { payload: { state: 'on' } });
        vi.mocked(websocket.send).mockRejectedValueOnce({
            code: 'invalid_format',
            message: 'rejected',
        });

        const { done } = await input(setNode, {
            payload: { state: 'bad', attributes: { a: 1 } },
        });

        expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        expect(await read(getNode)).toMatchObject({
            payload: 'on',
            attributes: undefined,
        });
    });

    it('gets nothing, without error, before any set', async () => {
        const { getNode } = setup();

        expect(await read(getNode)).toEqual({
            topic: 'kept',
            payload: undefined,
            previousValue: undefined,
            attributes: undefined,
        });
    });

    it.each([
        ['disconnected', { isConnected: false }],
        ['the integration is not loaded', { integrationVersion: NO_VERSION }],
    ])('gets at once while %s', async (_name, cause) => {
        const { setNode, getNode, websocket } = setup();
        await input(setNode, { payload: { state: 'on' } });
        if ('isConnected' in cause) {
            websocket.connectionState = 'disconnected' as never;
        } else {
            websocket.integrationVersion = cause.integrationVersion;
        }
        // Never resolves, so a queued Get would hang
        vi.spyOn(websocket, 'waitForIntegration').mockReturnValue(
            new Promise(() => {}),
        );

        expect(await read(getNode)).toMatchObject({ payload: 'on' });
    });

    it('gets the value after a restart, with resend off', async () => {
        const entityId = `entity-${++entities}`;
        const first = setup({ entityId });
        await input(first.setNode, { payload: { state: 'on' } });
        await closeAllNodes();

        const { getNode, websocket } = setup({ entityId });

        expect(await read(getNode)).toMatchObject({ payload: 'on' });
        await vi.waitFor(() =>
            expect(websocket.send).toHaveBeenCalledWith(
                expect.objectContaining({ type: 'nodered/discovery' }),
            ),
        );
        for (const [message] of vi.mocked(websocket.send).mock.calls) {
            expect(message).not.toHaveProperty('state');
            expect(message).not.toHaveProperty('attributes');
        }
    });

    it('does not let a flow change the stored value through a message', async () => {
        const { setNode, getNode } = setup();
        const attributes = { list: [1] };
        await input(setNode, { payload: { state: 'on', attributes } });
        attributes.list.push(2);
        ((await read(getNode)) as any).attributes.list.push(3);

        expect(await read(getNode)).toMatchObject({
            attributes: { list: [1] },
        });
    });

    it('ignores invalid Set settings, hidden in the editor, in a Get', async () => {
        const { setNode, getNode } = setup({
            get: {
                state: '',
                attributes: [{ property: '', value: '', valueType: 'str' }],
            },
        });
        await input(setNode, { payload: { state: 'on' } });

        expect(await read(getNode)).toMatchObject({ payload: 'on' });
    });

    it('ignores Set overrides in the message of a Get', async () => {
        const { getNode } = setup({ get: { inputOverride: 'allow' } });

        const { done } = await input(getNode, {
            payload: { state: { not: 'a state' }, stateType: 'nonsense' },
        });

        expect(done).toHaveBeenCalledExactlyOnceWith();
    });

    const OFFLINE = ['disconnected', 'the integration is not loaded'] as const;

    // Set up with the node offline
    async function offline(
        how: (typeof OFFLINE)[number],
        options: Parameters<typeof setup>[0] = {},
    ) {
        const harness = setup({
            ...options,
            set: { outputProperties: SENT_DATA, ...options.set },
        });
        // Registered first, as after a normal start
        await vi.waitFor(() =>
            expect(harness.sent('nodered/discovery').length).toBeGreaterThan(0),
        );
        harness.disconnect();
        if (how === 'the integration is not loaded') harness.connect();
        vi.mocked(harness.websocket.send).mockClear();
        // Never resolves, so a queued Set would hang
        vi.spyOn(harness.websocket, 'waitForIntegration').mockReturnValue(
            new Promise(() => {}),
        );
        return harness;
    }

    it.each(OFFLINE)(
        'saves a Set while %s, firing Listen and passing the message on',
        async (how) => {
            const { setNode, getNode, listenNode, websocket } =
                await offline(how);

            const { send, done, msg } = await input(setNode, {
                payload: { state: 'on', attributes: { Battery: 50 } },
            });

            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(send).toHaveBeenCalledExactlyOnceWith(msg);
            expect(msg.payload).toEqual({
                type: 'nodered/entity',
                server_id: 'server',
                node_id: expect.any(String),
                state: 'on',
                attributes: { battery: 50 },
                available: true,
            });
            expect(websocket.send).not.toHaveBeenCalled();
            expect(setNode.status).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    text: expect.stringContaining('saved, not sent'),
                }),
            );
            expect(await heard(listenNode)).toEqual({
                payload: 'on',
                previousValue: undefined,
                attributes: { battery: 50 },
            });
            expect(await read(getNode)).toMatchObject({
                payload: 'on',
                attributes: { battery: 50 },
            });
        },
    );

    it('keeps the other parts of the value with partial Sets offline', async () => {
        const { setNode, getNode, listenNode } = await offline('disconnected', {
            set: { state: 'absent' },
        });

        await input(setNode, {
            payload: { state: 'on', attributes: { a: 1 } },
        });
        await input(setNode, { payload: { attributes: { a: 2 } } });

        expect(await heard(listenNode, 2)).toEqual({
            payload: 'on',
            previousValue: 'on',
            attributes: { a: 2 },
        });

        await input(setNode, { payload: { state: 'off' } });

        expect(await read(getNode)).toMatchObject({
            payload: 'off',
            attributes: { a: 2 },
        });
    });

    it.each([
        ['a non-finite state', { state: Infinity }],
        ['a bad Available', { state: 'bad', available: 'maybe' }],
        ['a bad attribute', { state: 'bad', attributes: { a: null } }],
    ])('fails and stores nothing for %s offline', async (_name, payload) => {
        const { setNode, getNode, listenNode } = await offline('disconnected');

        const { done, send } = await input(setNode, { payload });

        expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        expect(send).not.toHaveBeenCalled();
        expect(await read(getNode)).toMatchObject({
            payload: undefined,
            attributes: undefined,
        });
        expect(listenNode.send).not.toHaveBeenCalled();
    });

    it.each(OFFLINE)(
        'sends what was Set while %s on reconnect, with resend on',
        async (how) => {
            const harness = await offline(how, { resend: true });

            await input(harness.setNode, {
                payload: {
                    state: 'on',
                    attributes: { a: 1 },
                    available: false,
                },
            });
            harness.connect();
            harness.loadIntegration();

            await vi.waitFor(() =>
                expect(harness.sent('nodered/discovery')).toEqual([
                    expect.objectContaining({
                        state: 'on',
                        attributes: { a: 1 },
                        available: false,
                    }),
                ]),
            );
        },
    );

    it('sends a value Set offline after a restart while disconnected', async () => {
        const entityId = `entity-${++entities}`;
        const first = await offline('disconnected', { entityId, resend: true });
        await input(first.setNode, { payload: { state: 'on' } });
        await closeAllNodes();

        const { sent } = setup({ entityId, resend: true });

        await vi.waitFor(() =>
            expect(sent('nodered/discovery')).toEqual([
                expect.objectContaining({ state: 'on', available: true }),
            ]),
        );
    });

    it('sends nothing Set offline on reconnect, with resend off', async () => {
        const { setNode, connect, loadIntegration, sent } =
            await offline('disconnected');

        await input(setNode, {
            payload: { state: 'on', attributes: { a: 1 }, available: false },
        });
        connect();
        loadIntegration();
        await vi.waitFor(() =>
            expect(sent('nodered/discovery')).toHaveLength(1),
        );

        for (const key of ['state', 'attributes', 'available']) {
            expect(sent('nodered/discovery')[0]).not.toHaveProperty(key);
        }
        expect(sent('nodered/entity')).toEqual([]);
    });

    it('drops only Available, with a warning, for an old integration', async () => {
        // A custom Available, which needs a newer integration when online
        const harness = await offline('disconnected', {
            resend: true,
            set: { available: 'false' },
        });

        const { done } = await input(harness.setNode, {
            payload: { state: 'on', attributes: { a: 1 } },
        });
        expect(done).toHaveBeenCalledExactlyOnceWith();
        harness.connect();
        harness.loadIntegration('4.2.3');

        await vi.waitFor(() =>
            expect(harness.sent('nodered/discovery')).toHaveLength(1),
        );
        const discovery = harness.sent('nodered/discovery')[0];
        expect(discovery).toMatchObject({ state: 'on', attributes: { a: 1 } });
        expect(discovery).not.toHaveProperty('available');
        expect(harness.entityConfig.warn).toHaveBeenCalledExactlyOnceWith(
            expect.stringContaining('available'),
        );

        // Dropped for good, so the next registration has nothing to warn of
        harness.disconnect();
        harness.connect();
        harness.loadIntegration('4.2.3');
        await vi.waitFor(() =>
            expect(harness.sent('nodered/discovery')).toHaveLength(2),
        );
        expect(harness.entityConfig.warn).toHaveBeenCalledOnce();
    });

    it('does not warn an old integration about the default Available', async () => {
        const harness = await offline('disconnected', { resend: true });
        await input(harness.setNode, { payload: { state: 'on' } });
        harness.connect();
        harness.loadIntegration('4.2.3');

        await vi.waitFor(() =>
            expect(harness.sent('nodered/discovery')).toHaveLength(1),
        );
        expect(harness.sent('nodered/discovery')[0]).toMatchObject({
            state: 'on',
        });
        expect(harness.sent('nodered/discovery')[0]).not.toHaveProperty(
            'available',
        );
        expect(harness.entityConfig.warn).not.toHaveBeenCalled();
    });

    // Hold back Home Assistant's replies so Sets land during registration
    function holdReplies(websocket: ReturnType<typeof setup>['websocket']) {
        const replies: { message: any; reply: () => void; reject: any }[] = [];
        vi.mocked(websocket.send).mockImplementation(
            (message) =>
                new Promise((resolve, reject) => {
                    replies.push({
                        message,
                        reply: () => resolve(undefined as never),
                        reject,
                    });
                }),
        );
        return replies;
    }

    it('sends a value Set while registering, with resend on', async () => {
        const { setNode, websocket } = setup({ resend: true });
        const replies = holdReplies(websocket);
        await vi.waitFor(() => expect(replies).toHaveLength(1));

        const set = input(setNode, { payload: { state: 'on' } });
        await vi.waitFor(() => expect(replies).toHaveLength(2));
        // Home Assistant replies in order; the Set's update may have arrived
        // before the entity existed
        replies[0].reply();
        replies[1].reply();

        await vi.waitFor(() => expect(replies).toHaveLength(3));
        replies[2].reply();
        await set;
        expect(replies[2].message).toMatchObject({
            type: 'nodered/entity',
            state: 'on',
        });
    });

    it('sends a value saved while Home Assistant rejects the saved state', async () => {
        const harness = await offline('disconnected', { resend: true });
        await input(harness.setNode, { payload: { state: 'bad' } });
        const replies = holdReplies(harness.websocket);
        harness.connect();
        harness.loadIntegration();
        await vi.waitFor(() => expect(replies).toHaveLength(1));

        // The integration goes away and a new value is saved before the reply
        harness.websocket.integrationVersion = NO_VERSION;
        await input(harness.setNode, { payload: { state: 'good' } });
        harness.websocket.integrationVersion = '5.1.0';
        replies[0].reject({ code: 'invalid_format', message: 'rejected' });
        await vi.waitFor(() => expect(replies).toHaveLength(2));
        replies[1].reply();

        await vi.waitFor(() => expect(replies).toHaveLength(3));
        replies[2].reply();
        expect(replies[2].message).toMatchObject({
            type: 'nodered/entity',
            state: 'good',
        });
        expect(await read(harness.getNode)).toMatchObject({ payload: 'good' });
    });

    it('resends nothing older than a Set still on its way', async () => {
        const { setNode, getNode, listenNode, websocket } = setup({
            resend: true,
        });
        const replies = holdReplies(websocket);
        await vi.waitFor(() => expect(replies).toHaveLength(1));

        const first = input(setNode, { payload: { state: 'a' } });
        await vi.waitFor(() => expect(replies).toHaveLength(2));
        const second = input(setNode, { payload: { state: 'b' } });
        await vi.waitFor(() => expect(replies).toHaveLength(3));
        replies[0].reply();
        replies[1].reply();
        await first;
        // Each event has its own Set's value
        expect(await heard(listenNode)).toMatchObject({ payload: 'a' });
        replies[2].reply();
        await second;

        await vi.waitFor(() => expect(replies).toHaveLength(4));
        replies[3].reply();
        expect(replies[3].message).toMatchObject({ state: 'b' });
        expect(await read(getNode)).toMatchObject({ payload: 'b' });
    });

    it('keeps a newer offline Set when an older one is accepted', async () => {
        const { setNode, getNode, listenNode, websocket } = setup();
        await vi.waitFor(() => expect(websocket.send).toHaveBeenCalled());
        const replies = holdReplies(websocket);

        const first = input(setNode, {
            payload: { state: 'a', attributes: { from: 'a' } },
        });
        await vi.waitFor(() => expect(replies).toHaveLength(1));
        websocket.integrationVersion = NO_VERSION;
        await input(setNode, { payload: { state: 'b' } });
        expect(await heard(listenNode)).toMatchObject({ payload: 'b' });
        replies[0].reply();
        await first;

        expect(await heard(listenNode, 2)).toMatchObject({
            payload: 'a',
            attributes: { from: 'a' },
        });
        expect(await read(getNode)).toMatchObject({
            payload: 'b',
            attributes: { from: 'a' },
        });
    });

    it('leaves Available out of a Set saved offline without one', async () => {
        const { setNode } = await offline('disconnected', {
            set: { available: 'nothing', availableType: 'msg' },
        });

        const { msg } = await input(setNode, { payload: { state: 'on' } });

        expect(msg.payload).toMatchObject({ state: 'on' });
        expect(msg.payload).not.toHaveProperty('available');
    });

    it('gives Listen no state for attributes Set before any state', async () => {
        const { setNode, listenNode } = setup({ set: { state: 'absent' } });

        await input(setNode, { payload: { attributes: { a: 1 } } });

        expect(await heard(listenNode)).toMatchObject({
            payload: undefined,
            attributes: { a: 1 },
        });
    });

    it('fails a Set whose send is rejected with no error', async () => {
        const { setNode, websocket } = setup();
        await vi.waitFor(() => expect(websocket.send).toHaveBeenCalled());
        vi.mocked(websocket.send).mockRejectedValueOnce('boom');

        const { send, done } = await input(setNode, {
            payload: { state: 'on' },
        });

        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: 'Error updating entity. "boom"',
            }),
        );
    });

    it('logs a saved state that fails to send after registering', async () => {
        const { setNode, entityConfig, websocket } = setup({ resend: true });
        const error = vi.spyOn(entityConfig, 'error');
        const replies = holdReplies(websocket);
        await vi.waitFor(() => expect(replies).toHaveLength(1));
        const set = input(setNode, { payload: { state: 'on' } });
        await vi.waitFor(() => expect(replies).toHaveLength(2));
        replies[0].reply();
        replies[1].reply();
        await set;

        await vi.waitFor(() => expect(replies).toHaveLength(3));
        replies[2].reject(new Error('lost'));

        await vi.waitFor(() =>
            expect(error).toHaveBeenCalledExactlyOnceWith(
                'Error sending the saved state. Error Message: lost',
            ),
        );
    });
});
