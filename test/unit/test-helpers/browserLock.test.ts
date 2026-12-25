import net, { type AddressInfo } from 'net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { acquireLock } from '../../helpers/browserLock';

/** A port that was free a moment ago. */
async function freePort(): Promise<number> {
    const server = net.createServer();
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );
    const { port } = server.address() as AddressInfo;
    await new Promise((resolve) => server.close(resolve));
    return port;
}

describe('acquireLock', () => {
    let port: number;
    const cleanups: (() => Promise<unknown>)[] = [];

    beforeEach(async () => {
        port = await freePort();
    });
    afterEach(async () => {
        for (const cleanup of cleanups.splice(0)) await cleanup();
    });

    it('should make a second run wait until the first releases', async () => {
        const log = vi.fn();
        const release = await acquireLock(port, log);
        expect(log).not.toHaveBeenCalled();

        let acquired = false;
        const second = acquireLock(port, log).then((releaseSecond) => {
            acquired = true;
            cleanups.push(releaseSecond);
        });
        await vi.waitFor(() =>
            expect(log).toHaveBeenCalledExactlyOnceWith(
                expect.stringContaining(`process ${process.pid} in `),
            ),
        );
        expect(acquired).toBe(false);

        await release();
        await second;
        expect(acquired).toBe(true);
    });

    it('should fail when another program has the port', async () => {
        const other = net.createServer((socket) => socket.end('HTTP/1.1 400'));
        await new Promise<void>((resolve) =>
            other.listen(port, '127.0.0.1', resolve),
        );
        cleanups.push(() => new Promise((resolve) => other.close(resolve)));

        await expect(acquireLock(port, vi.fn())).rejects.toThrow(
            'BROWSER_LOCK=off',
        );
    });
});
