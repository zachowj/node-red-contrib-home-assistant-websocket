import EventEmitter from 'events';
import { Node } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import ClientEvents from '../../../../src/common/events/ClientEvents';
import { NodeEvent } from '../../../../src/common/events/Events';
import { ClientEvent } from '../../../../src/homeAssistant/Websocket';

/** Creates a node with its client events on the server's event bus. */
function createNode(emitter: EventEmitter) {
    const nodeEvents = new EventEmitter();
    const node = mock<Node>();
    node.on.mockImplementation((event: string, listener: any) => {
        nodeEvents.on(event, listener);
        return node;
    });
    // eslint-disable-next-line no-new
    new ClientEvents({ node, emitter });

    return {
        node,
        close: () => nodeEvents.emit(NodeEvent.Close, false, vi.fn()),
    };
}

/** Lets the listeners, which are async, finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('ClientEvents', () => {
    it('logs the message of a connection error', async () => {
        const emitter = new EventEmitter();
        const { node } = createNode(emitter);

        emitter.emit(ClientEvent.Error, new Error('lost'));
        await settle();

        expect(node.error).toHaveBeenCalledExactlyOnceWith('lost');
    });

    it.each([undefined, 2])(
        'logs nothing for an error without a message (%s)',
        async (error) => {
            const emitter = new EventEmitter();
            const { node } = createNode(emitter);

            emitter.emit(ClientEvent.Error, error);
            await settle();

            expect(node.error).not.toHaveBeenCalled();
        },
    );

    it('removes the connection error listener when the node closes', async () => {
        const emitter = new EventEmitter();
        const closed = createNode(emitter);
        const open = createNode(emitter);

        closed.close();

        expect(emitter.listenerCount(ClientEvent.Error)).toBe(1);
        emitter.emit(ClientEvent.Error, new Error('lost'));
        await settle();
        expect(closed.node.error).not.toHaveBeenCalled();
        expect(open.node.error).toHaveBeenCalledOnce();
    });
});
