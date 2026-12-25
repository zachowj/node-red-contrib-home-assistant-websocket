import net from 'net';

/** Below the ports the OS hands out by itself, so nothing takes it by chance. */
const LOCK_PORT = 21847;
const GREETING = 'ha-ws-browser-tests';
const GREETING_TIMEOUT = 30_000;
const RETRY_DELAY = 250;

type Release = () => Promise<void>;

/** Listens on the port, or gives `undefined` when something else has it. */
function listen(port: number): Promise<Release | undefined> {
    return new Promise((resolve, reject) => {
        const waiting = new Set<net.Socket>();
        const server = net.createServer((socket) => {
            waiting.add(socket);
            socket.on('error', () => {});
            socket.on('close', () => waiting.delete(socket));
            socket.write(`${GREETING} ${process.pid} in ${process.cwd()}\n`);
        });
        server.on('error', (err: NodeJS.ErrnoException) =>
            err.code === 'EADDRINUSE' ? resolve(undefined) : reject(err),
        );
        server.listen(port, '127.0.0.1', () => {
            server.unref();
            resolve(
                () =>
                    new Promise((resolve) => {
                        server.close(() => resolve());
                        waiting.forEach((socket) => socket.destroy());
                    }),
            );
        });
    });
}

/** Resolves once the holder lets go; rejects when it isn't a test run. */
function holderDone(
    port: number,
    onHolder: (holder: string) => void,
): Promise<void> {
    return new Promise((resolve, reject) => {
        const socket = net.connect(port, '127.0.0.1');
        const notOurs = () => {
            socket.destroy();
            reject(
                new Error(
                    `Port ${port}, the lock for browser tests, is used by another program. Set BROWSER_LOCK=off to run without the lock.`,
                ),
            );
        };
        const timer = setTimeout(notOurs, GREETING_TIMEOUT);
        socket.once('data', (data) => {
            clearTimeout(timer);
            const text = data.toString();
            if (!text.startsWith(GREETING)) return notOurs();
            onHolder(text.slice(GREETING.length).trim());
        });
        // the holder went away while connecting; `close` follows
        socket.on('error', () => {});
        socket.on('close', () => {
            clearTimeout(timer);
            resolve();
        });
    });
}

/** Waits for the lock, and gives the function that releases it. */
export async function acquireLock(
    port: number,
    log: (message: string) => void,
): Promise<Release> {
    let announced = '';
    for (;;) {
        const release = await listen(port);
        if (release) return release;
        await holderDone(port, (holder) => {
            if (holder === announced) return;
            announced = holder;
            log(`Waiting for the browser tests of process ${holder}`);
        });
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY));
    }
}

// Vitest loads this file once per project, all in one process
const shared = globalThis as typeof globalThis & {
    haWsBrowserLock?: { users: number; release: Promise<Release> };
};

/**
 * Global setup that lets one browser suite run at a time on this machine, over
 * all worktrees: two at once run out of memory and time out. The lock is an open
 * port, so the OS frees it when a run is killed. CI and `BROWSER_LOCK=off` skip
 * it.
 */
export default async function browserLock(): Promise<Release> {
    if (process.env.CI || process.env.BROWSER_LOCK === 'off') {
        return async () => {};
    }
    const lock = (shared.haWsBrowserLock ??= {
        users: 0,
        release: acquireLock(LOCK_PORT, (message) => console.warn(message)),
    });
    lock.users++;
    const release = await lock.release;
    return async () => {
        if (--lock.users > 0) return;
        shared.haWsBrowserLock = undefined;
        await release();
    };
}
