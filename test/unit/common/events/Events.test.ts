import EventEmitter from 'events';
import { Node } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import Events from '../../../../src/common/events/Events';

/** Lets the listeners, which are async, finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('Events', () => {
    describe('the function addListener returns', () => {
        it('removes only that listener', async () => {
            const emitter = new EventEmitter();
            const events = new Events({ node: mock<Node>(), emitter });
            const removed = vi.fn();
            const kept = vi.fn();
            const remove = events.addListener('changed', removed);
            events.addListener('changed', kept);

            remove();
            emitter.emit('changed', 'on');
            await settle();

            expect(removed).not.toHaveBeenCalled();
            expect(kept).toHaveBeenCalledExactlyOnceWith('on');
        });

        it('removes a listener added with once', async () => {
            const emitter = new EventEmitter();
            const events = new Events({ node: mock<Node>(), emitter });
            const removed = vi.fn();
            const remove = events.addListener('changed', removed, {
                once: true,
            });

            remove();
            emitter.emit('changed');
            await settle();

            expect(removed).not.toHaveBeenCalled();
        });
    });
});
