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
    }: {
        entityId?: string;
        resend?: boolean;
        set?: Record<string, unknown>;
        get?: Record<string, unknown>;
    } = {}) {
        const server = createServer();
        const entityConfig = createEntityConfig('sensor', `${name}-entity`, {
            id: entityId,
            resend,
        });
        const node = (id: string, overrides: Record<string, unknown>) =>
            buildNode(
                constructor,
                fixtureConfig('sensor', `${name}-get`, {
                    id,
                    entityConfig: entityConfig.id,
                    ...overrides,
                }),
            );
        return {
            ...server,
            entityConfig,
            setNode: node(`${entityId}-set`, {
                mode: 'set',
                inputOverride: 'allow',
                outputProperties: [],
                ...set,
            }),
            getNode: node(`${entityId}-get`, get),
        };
    }

    async function read(getNode: RuntimeNode) {
        const { send, done, msg } = await input(getNode, { topic: 'kept' });
        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(send).toHaveBeenCalledExactlyOnceWith(msg);
        return msg;
    }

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
