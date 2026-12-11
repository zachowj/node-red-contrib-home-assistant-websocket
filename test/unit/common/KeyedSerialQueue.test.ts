import { describe, expect, it } from 'vitest';

import KeyedSerialQueue from '../../../src/common/KeyedSerialQueue';

function deferred() {
    let resolveFn!: () => void;
    const promise = new Promise<void>((resolve) => {
        resolveFn = resolve;
    });
    return { promise, resolve: () => resolveFn() };
}

async function flush() {
    for (let i = 0; i < 10; i++) {
        await Promise.resolve();
    }
}

describe('KeyedSerialQueue', function () {
    it('runs tasks with the same key one at a time in the order they were added', async function () {
        const queue = new KeyedSerialQueue();
        const log: string[] = [];
        const first = deferred();

        const p1 = queue.enqueue('a', async () => {
            log.push('1 start');
            await first.promise;
            log.push('1 end');
        });
        const p2 = queue.enqueue('a', async () => {
            log.push('2 start');
        });

        await flush();
        expect(log).toEqual(['1 start']);

        first.resolve();
        await Promise.all([p1, p2]);
        expect(log).toEqual(['1 start', '1 end', '2 start']);
    });

    it("rejects each call with that task's own error", async function () {
        const queue = new KeyedSerialQueue();
        const err1 = new Error('one');
        const err2 = new Error('two');

        const p1 = queue.enqueue('a', async () => {
            throw err1;
        });
        const p2 = queue.enqueue('a', () => {
            throw err2;
        });

        await expect(p1).rejects.toBe(err1);
        await expect(p2).rejects.toBe(err2);
    });

    it('keeps running later tasks with the same key after a task fails', async function () {
        const queue = new KeyedSerialQueue();
        let ran = false;

        const p1 = queue.enqueue('a', async () => {
            throw new Error('fail');
        });
        const p2 = queue.enqueue('a', async () => {
            ran = true;
        });

        await expect(p1).rejects.toThrow('fail');
        await expect(p2).resolves.toBeUndefined();
        expect(ran).toBe(true);
    });

    it('runs tasks with different keys independently', async function () {
        const queue = new KeyedSerialQueue();
        const blocked = deferred();
        let bRan = false;

        const pa = queue.enqueue('a', () => blocked.promise);
        const pb = queue.enqueue('b', async () => {
            bRan = true;
        });

        await pb;
        expect(bRan).toBe(true);

        blocked.resolve();
        await pa;
    });

    it('removes keys once their tasks have settled', async function () {
        const queue = new KeyedSerialQueue();
        const blocked = deferred();

        const p1 = queue.enqueue('a', () => blocked.promise);
        const p2 = queue.enqueue('a', async () => {
            throw new Error('fail');
        });
        const p3 = queue.enqueue('b', async () => undefined);
        expect(queue.size).toBe(2);

        await p3;
        await flush();
        expect(queue.size).toBe(1);

        blocked.resolve();
        await p1;
        await expect(p2).rejects.toThrow('fail');
        await flush();
        expect(queue.size).toBe(0);
    });
});
