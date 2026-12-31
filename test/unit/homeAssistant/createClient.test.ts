import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { setRED } from '../../../src/globals';
import {
    closeHomeAssistant,
    createHomeAssistantClient,
    getHomeAssistant,
    hasCredentials,
    homeAssistantConnections,
    SUPERVISOR_URL,
} from '../../../src/homeAssistant';
import HomeAssistant from '../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../src/homeAssistant/Http';
import WebsocketAPI, {
    ClientEvent,
} from '../../../src/homeAssistant/Websocket';
import Comms from '../../../src/nodes/config-server/Comms';
import ConnectionLog from '../../../src/nodes/config-server/ConnectionLog';
import EditorContext from '../../../src/nodes/config-server/EditorContext';
import { ServerNode, ServerNodeConfig } from '../../../src/types/nodes';
import { translateKey } from '../../helpers/translate';

vi.mock('../../../src/homeAssistant/Http', () => ({ default: vi.fn() }));
vi.mock('../../../src/homeAssistant/Websocket', async (importOriginal) => ({
    ...(await importOriginal<
        typeof import('../../../src/homeAssistant/Websocket')
    >()),
    default: vi.fn(),
}));
vi.mock('../../../src/nodes/config-server/Comms', () => ({ default: vi.fn() }));
vi.mock('../../../src/nodes/config-server/ConnectionLog', () => ({
    default: vi.fn(),
}));
vi.mock('../../../src/nodes/config-server/EditorContext', () => ({
    default: vi.fn(),
}));

const websocketMock = vi.mocked(WebsocketAPI);
const httpMock = vi.mocked(HttpAPI);

function makeNode(
    id: string,
    config: Partial<ServerNodeConfig> = {},
    credentials = { host: 'http://ha:8123/', access_token: 'token' },
) {
    return {
        id,
        config: { rejectUnauthorizedCerts: true, ...config },
        credentials,
        error: vi.fn(),
        on: vi.fn(),
    } as unknown as ServerNode<typeof credentials>;
}

describe('homeAssistant client creation', function () {
    let connect: ReturnType<typeof vi.fn>;
    let close: ReturnType<typeof vi.fn>;

    beforeAll(function () {
        setRED({ _: translateKey } as unknown as NodeAPI);
    });

    beforeEach(function () {
        connect = vi.fn().mockResolvedValue(undefined);
        close = vi.fn().mockResolvedValue(undefined);
        websocketMock.mockReset().mockImplementation(function () {
            return { connect, close, subscribeEvents: vi.fn() } as never;
        });
        httpMock.mockReset().mockImplementation(function () {
            return {} as never;
        });
        vi.mocked(Comms).mockReset();
        vi.mocked(ConnectionLog).mockReset();
        vi.mocked(EditorContext).mockReset();
    });

    afterEach(function () {
        homeAssistantConnections.clear();
        vi.unstubAllEnvs();
    });

    describe('hasCredentials', function () {
        it('requires both host and token', function () {
            expect(hasCredentials({ host: 'h', access_token: 't' })).toBe(true);
            expect(hasCredentials({ host: '', access_token: 't' })).toBe(false);
            expect(hasCredentials({ host: 'h', access_token: '' })).toBe(false);
        });
    });

    describe('createHomeAssistantClient', function () {
        it('throws without credentials unless running as the add-on', function () {
            const node = makeNode('n1', {}, { host: '', access_token: '' });

            expect(() => createHomeAssistantClient(node)).toThrow(
                'No credentials provided',
            );
            expect(homeAssistantConnections.has('n1')).toBe(false);
        });

        it('allows missing credentials for the add-on', function () {
            vi.stubEnv('SUPERVISOR_TOKEN', 'sup');
            const node = makeNode(
                'n2',
                { addon: true },
                { host: '', access_token: '' },
            );

            createHomeAssistantClient(node);

            expect(websocketMock.mock.calls[0][0]).toMatchObject({
                host: SUPERVISOR_URL,
                access_token: 'sup',
            });
            expect(httpMock.mock.calls[0][0]).toMatchObject({
                host: SUPERVISOR_URL,
                access_token: 'sup',
            });
        });

        it('builds the clients from normalized credentials and connects', function () {
            const node = makeNode('n3', { rejectUnauthorizedCerts: false });

            const ha = createHomeAssistantClient(node);

            expect(httpMock.mock.calls[0][0]).toEqual({
                host: 'http://ha:8123',
                access_token: 'token',
                rejectUnauthorizedCerts: false,
            });
            expect(websocketMock.mock.calls[0][0]).toEqual({
                host: 'http://ha:8123',
                access_token: 'token',
                rejectUnauthorizedCerts: false,
                connectionDelay: false,
                heartbeatInterval: 0,
            });
            expect(connect).toHaveBeenCalledOnce();
            expect(homeAssistantConnections.get('n3')).toBe(ha);
        });

        it('returns the cached client for the same node', function () {
            const node = makeNode('n4');

            const first = createHomeAssistantClient(node);
            const second = createHomeAssistantClient(node);

            expect(second).toBe(first);
            expect(websocketMock).toHaveBeenCalledOnce();
            expect(connect).toHaveBeenCalledOnce();
        });

        it('passes the heartbeat interval only when enabled and an integer', function () {
            createHomeAssistantClient(
                makeNode('h1', { heartbeat: true, heartbeatInterval: 15 }),
            );
            createHomeAssistantClient(
                makeNode('h2', { heartbeat: false, heartbeatInterval: 15 }),
            );
            createHomeAssistantClient(
                makeNode('h3', { heartbeat: true, heartbeatInterval: 1.5 }),
            );

            const intervals = websocketMock.mock.calls.map(
                (c) => c[0].heartbeatInterval,
            );
            expect(intervals).toEqual([15, 0, 0]);
        });

        it('only applies the connection delay to the supervisor host', function () {
            vi.stubEnv('SUPERVISOR_TOKEN', 'sup');
            createHomeAssistantClient(
                makeNode('d1', { connectionDelay: true }),
            );
            createHomeAssistantClient(
                makeNode(
                    'd2',
                    { connectionDelay: true },
                    { host: SUPERVISOR_URL, access_token: 'x' },
                ),
            );

            expect(
                websocketMock.mock.calls.map((c) => c[0].connectionDelay),
            ).toEqual([false, true]);
        });

        it('tells Comms when the server node closes', function () {
            const onClose = vi.fn();
            vi.mocked(Comms).mockImplementation(function () {
                return { onClose } as never;
            });
            const node = makeNode('w0');

            createHomeAssistantClient(node);
            expect(onClose).not.toHaveBeenCalled();
            for (const [event, listener] of vi.mocked(node.on).mock.calls) {
                if (String(event) === 'close') {
                    (listener as (removed: boolean, done: () => void) => void)(
                        false,
                        vi.fn(),
                    );
                }
            }

            expect(onClose).toHaveBeenCalledOnce();
        });

        it('wires up Comms and ConnectionLog, and EditorContext only when enabled', function () {
            createHomeAssistantClient(makeNode('w1'));
            expect(Comms).toHaveBeenCalledOnce();
            expect(ConnectionLog).toHaveBeenCalledOnce();
            expect(EditorContext).not.toHaveBeenCalled();

            createHomeAssistantClient(
                makeNode('w2', { enableGlobalContextStore: true }),
            );
            expect(EditorContext).toHaveBeenCalledOnce();
        });

        it('subscribes to HA events once, on the first connection', function () {
            const spy = vi
                .spyOn(HomeAssistant.prototype, 'subscribeEvents')
                .mockResolvedValue(undefined as never);
            const ha = createHomeAssistantClient(makeNode('s1'));

            ha.eventBus.emit(ClientEvent.Connected);
            ha.eventBus.emit(ClientEvent.Connected);

            expect(spy).toHaveBeenCalledOnce();
            spy.mockRestore();
        });

        it('reports a failed first connection on the node', async function () {
            const err = new Error('refused');
            connect.mockRejectedValue(err);
            const node = makeNode('e1');

            createHomeAssistantClient(node);
            await Promise.resolve();

            expect(node.error).toHaveBeenCalledWith(err);
            expect(homeAssistantConnections.has('e1')).toBe(true);
        });

        it('does not cache a client when credentials are invalid', function () {
            const node = makeNode(
                'bad',
                {},
                { host: 'ftp://ha', access_token: 't' },
            );

            expect(() => createHomeAssistantClient(node)).toThrow(
                'Home Assistant base URL needs to begin with http:// or https://',
            );
            expect(homeAssistantConnections.has('bad')).toBe(false);
            expect(websocketMock).not.toHaveBeenCalled();
        });
    });

    describe('getHomeAssistant', function () {
        it('creates the client on first use and reuses it after', function () {
            const node = makeNode('g1');

            const first = getHomeAssistant(node);
            const second = getHomeAssistant(node);

            expect(second).toBe(first);
            expect(websocketMock).toHaveBeenCalledOnce();
        });
    });

    describe('closeHomeAssistant', function () {
        it('closes the websocket and forgets the client', async function () {
            createHomeAssistantClient(makeNode('c1'));

            await closeHomeAssistant('c1');

            expect(close).toHaveBeenCalledOnce();
            expect(homeAssistantConnections.has('c1')).toBe(false);
        });

        it('creates a fresh client after closing', async function () {
            const node = makeNode('c2');
            const first = createHomeAssistantClient(node);
            await closeHomeAssistant('c2');

            const second = createHomeAssistantClient(node);

            expect(second).not.toBe(first);
            expect(websocketMock).toHaveBeenCalledTimes(2);
        });

        it('ignores an unknown node id', async function () {
            await expect(closeHomeAssistant('nope')).resolves.toBeUndefined();
            expect(close).not.toHaveBeenCalled();
        });
    });

    it('uses a shared event bus with no listener limit', function () {
        const ha = createHomeAssistantClient(makeNode('b1'));

        expect(ha.eventBus).toBeInstanceOf(EventEmitter);
        expect(ha.eventBus.getMaxListeners()).toBe(0);
    });
});
