import { EventEmitter } from 'events';
import { ERR_INVALID_AUTH } from 'home-assistant-js-websocket';
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from 'vitest';

import createSocket, {
    atLeastHaVersion,
} from '../../../src/homeAssistant/createSocket';

type FakeSocket = EventEmitter & {
    close: Mock;
    send: Mock;
    terminate: Mock;
};

const { FakeWebSocket } = await vi.hoisted(async () => {
    const { EventEmitter } = await import('events');

    class FakeWebSocket extends EventEmitter {
        static instances: FakeSocket[] = [];

        close = vi.fn(() => this.emit('close'));
        send = vi.fn();
        terminate = vi.fn();

        constructor() {
            super();
            FakeWebSocket.instances.push(this);
        }
    }

    return { FakeWebSocket };
});

vi.mock('ws', () => ({ default: FakeWebSocket }));

const options = {
    auth: { type: 'auth', access_token: 'token' },
    connectionDelay: false,
    eventBus: new EventEmitter(),
    rejectUnauthorizedCerts: true,
    url: 'ws://localhost:8123/api/websocket',
};

describe('createSocket', function () {
    beforeEach(function () {
        vi.useFakeTimers();
        FakeWebSocket.instances = [];
    });

    afterEach(function () {
        vi.useRealTimers();
    });

    it('should close and retry when the auth phase receives invalid JSON', async function () {
        const promise = createSocket(options);
        await vi.advanceTimersByTimeAsync(0);
        const [socket] = FakeWebSocket.instances;
        socket.emit('open');

        expect(() =>
            socket.emit('message', Buffer.from('{nuLl'), false),
        ).not.toThrow();
        expect(socket.close).toHaveBeenCalledOnce();

        await vi.advanceTimersByTimeAsync(5000);
        expect(FakeWebSocket.instances).toHaveLength(2);

        FakeWebSocket.instances[1].emit(
            'message',
            Buffer.from(
                JSON.stringify({ type: 'auth_ok', ha_version: '2026.11.0' }),
            ),
            false,
        );
        await expect(promise).resolves.toBe(FakeWebSocket.instances[1]);
    });
    const start = async () => {
        const promise = createSocket(options);
        await vi.advanceTimersByTimeAsync(0);
        return { promise, socket: FakeWebSocket.instances[0] };
    };
    const msg = (socket: FakeSocket, body: unknown) =>
        socket.emit('message', Buffer.from(JSON.stringify(body)), false);

    it('should wait 5s before connecting when connectionDelay is not false', async function () {
        createSocket({ ...options, connectionDelay: true }).catch(() => {});
        await vi.advanceTimersByTimeAsync(4999);
        expect(FakeWebSocket.instances).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(1);
        expect(FakeWebSocket.instances).toHaveLength(1);
    });

    it('should send auth on open', async function () {
        const { socket } = await start();
        socket.emit('open');
        expect(socket.send).toHaveBeenCalledWith(JSON.stringify(options.auth));
    });

    it('should reject with invalid auth when send throws ERR_INVALID_AUTH', async function () {
        const { promise, socket } = await start();
        socket.send.mockImplementation(() => {
            throw ERR_INVALID_AUTH;
        });
        socket.emit('open');
        await expect(promise).rejects.toBe(ERR_INVALID_AUTH);
    });

    it('should retry when send throws another error', async function () {
        const { socket } = await start();
        socket.send.mockImplementation(() => {
            throw new Error('boom');
        });
        socket.emit('open');
        await vi.advanceTimersByTimeAsync(5000);
        expect(FakeWebSocket.instances).toHaveLength(2);
    });

    it('should ignore binary messages', async function () {
        const { socket } = await start();
        socket.emit('message', Buffer.from('x'), true);
        expect(socket.close).not.toHaveBeenCalled();
    });

    it('should ignore auth_required and unknown messages', async function () {
        const { socket } = await start();
        msg(socket, { type: 'auth_required' });
        msg(socket, { type: 'whatever' });
        expect(socket.close).not.toHaveBeenCalled();
    });

    it('should reject on auth_invalid without retrying', async function () {
        const { promise, socket } = await start();
        msg(socket, { type: 'auth_invalid' });
        await expect(promise).rejects.toBe(ERR_INVALID_AUTH);
        await vi.advanceTimersByTimeAsync(10000);
        expect(FakeWebSocket.instances).toHaveLength(1);
    });

    it('should reject on error after auth_invalid', async function () {
        const { promise, socket } = await start();
        socket.close.mockImplementationOnce(() => undefined);
        msg(socket, { type: 'auth_invalid' });
        socket.emit('error', new Error('x'));
        await expect(promise).rejects.toBe(ERR_INVALID_AUTH);
    });

    it('should resolve on auth_ok and enable coalescing on new versions', async function () {
        const { promise, socket } = await start();
        msg(socket, { type: 'auth_ok', ha_version: '2022.9.0' });
        await expect(promise).resolves.toBe(socket);
        expect(socket.send).toHaveBeenCalledWith(
            JSON.stringify({
                type: 'supported_features',
                id: 1,
                features: { coalesce_messages: 1 },
            }),
        );
        expect(socket.listenerCount('message')).toBe(0);
        await vi.advanceTimersByTimeAsync(60000);
        expect(socket.terminate).not.toHaveBeenCalled();
    });

    it('should not enable coalescing on old versions', async function () {
        const { promise, socket } = await start();
        msg(socket, { type: 'auth_ok', ha_version: '2022.8.9' });
        await promise;
        expect(socket.send).not.toHaveBeenCalled();
    });

    it('should terminate when auth_ok does not arrive in time', async function () {
        const { socket } = await start();
        await vi.advanceTimersByTimeAsync(45000);
        expect(socket.terminate).toHaveBeenCalledOnce();
    });

    it('should retry after a close and clear the auth timeout', async function () {
        const { socket } = await start();
        socket.emit('close');
        await vi.advanceTimersByTimeAsync(50000);
        expect(FakeWebSocket.instances.length).toBeGreaterThan(1);
        expect(socket.terminate).not.toHaveBeenCalled();
    });

    it.each([
        ['an Error', new Error('bad')],
        ['a string', 'bad'],
        ['nothing', undefined],
        [
            'a throwing message',
            {
                get message(): string {
                    throw new Error('nope');
                },
            },
        ],
    ])('should retry after an error with %s', async function (_n, err) {
        const { socket } = await start();
        socket.emit('error', err);
        await vi.advanceTimersByTimeAsync(5000);
        expect(FakeWebSocket.instances).toHaveLength(2);
    });

    it('should retry after an unstringable error', async function () {
        const { socket } = await start();
        socket.emit('error', {
            toString() {
                throw new Error('nope');
            },
        });
        await vi.advanceTimersByTimeAsync(5000);
        expect(FakeWebSocket.instances).toHaveLength(2);
    });
});

describe('atLeastHaVersion', function () {
    it.each([
        ['2023.1.0', 2022, 9, undefined, true],
        ['2022.10.0', 2022, 9, undefined, true],
        ['2022.8.0', 2022, 9, undefined, false],
        ['2021.12.0', 2022, 9, undefined, false],
        ['2022.10.0', 2022, 9, 1, true],
        ['2022.9.0', 2022, 9, 1, false],
        ['2022.9.2', 2022, 9, 1, true],
        ['2022.9.1', 2022, 9, 1, true],
        ['2022.8.9', 2022, 9, 1, false],
    ])('%s >= %i.%i.%s is %s', (v, ma, mi, pa, want) => {
        expect(atLeastHaVersion(v, ma, mi, pa)).toBe(want);
    });
});
