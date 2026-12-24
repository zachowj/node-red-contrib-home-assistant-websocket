import { afterEach, describe, expect, it, vi } from 'vitest';

import { NO_VERSION } from '../../src/const';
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
    ])('gets at once while %s', async (_name, away) => {
        const { setNode, getNode, websocket } = setup();
        await input(setNode, { payload: { state: 'on' } });
        if ('isConnected' in away) {
            websocket.connectionState = 'disconnected' as never;
        } else {
            websocket.integrationVersion = away.integrationVersion;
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

    it('ignores Set overrides in the message of a Get', async () => {
        const { getNode } = setup({ get: { inputOverride: 'allow' } });

        const { done } = await input(getNode, {
            payload: { state: { not: 'a state' }, stateType: 'nonsense' },
        });

        expect(done).toHaveBeenCalledExactlyOnceWith();
    });
});
