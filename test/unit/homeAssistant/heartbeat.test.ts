import type { Connection } from 'home-assistant-js-websocket';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { startHeartbeat } from '../../../src/homeAssistant/heartbeat';

function makeClient(ping: () => Promise<unknown>) {
    return {
        ping: vi.fn(ping),
        reconnect: vi.fn(),
    } as unknown as Connection & {
        ping: ReturnType<typeof vi.fn>;
        reconnect: ReturnType<typeof vi.fn>;
    };
}

describe('startHeartbeat', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('pings once per interval and does not reconnect when pong arrives', async () => {
        const client = makeClient(async () => 'pong');
        startHeartbeat(client, 30, 'host');

        await vi.advanceTimersByTimeAsync(30000);
        expect(client.ping).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(10000);
        expect(client.reconnect).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(20000);
        expect(client.ping).toHaveBeenCalledTimes(2);
        expect(client.reconnect).not.toHaveBeenCalled();
    });

    it('enforces a 10 second minimum interval', async () => {
        const client = makeClient(async () => 'pong');
        startHeartbeat(client, 1, 'host');

        await vi.advanceTimersByTimeAsync(9999);
        expect(client.ping).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(client.ping).toHaveBeenCalledTimes(1);
    });

    it('forces a reconnect when no pong arrives within 5 seconds', async () => {
        const client = makeClient(() => new Promise(() => {}));
        startHeartbeat(client, 30, 'host');

        await vi.advanceTimersByTimeAsync(30000);
        await vi.advanceTimersByTimeAsync(4999);
        expect(client.reconnect).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(client.reconnect).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('forces a reconnect when ping rejects and no pong follows', async () => {
        const client = makeClient(() => Promise.reject(new Error('closed')));
        startHeartbeat(client, 30, 'host');

        await vi.advanceTimersByTimeAsync(35000);
        expect(client.reconnect).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('keeps pinging after a missed pong until stopped', async () => {
        const client = makeClient(() => new Promise(() => {}));
        startHeartbeat(client, 30, 'host');

        await vi.advanceTimersByTimeAsync(65000);
        expect(client.ping).toHaveBeenCalledTimes(2);
        expect(client.reconnect).toHaveBeenCalledTimes(2);
    });

    it('stop() cancels future pings', async () => {
        const client = makeClient(async () => 'pong');
        const stop = startHeartbeat(client, 30, 'host');

        stop();
        await vi.advanceTimersByTimeAsync(120000);
        expect(client.ping).not.toHaveBeenCalled();
    });

    it('stop() cancels a pending missed-pong reconnect', async () => {
        const client = makeClient(() => new Promise(() => {}));
        const stop = startHeartbeat(client, 30, 'host');

        await vi.advanceTimersByTimeAsync(30000);
        stop();
        await vi.advanceTimersByTimeAsync(10000);
        expect(client.reconnect).not.toHaveBeenCalled();
    });
});
