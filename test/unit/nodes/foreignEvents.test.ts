import { afterEach, describe, expect, it } from 'vitest';

import WebsocketAPI from '../../../src/homeAssistant/Websocket';
import { buildExposedNode, exposedNodeKind } from '../../helpers/exposedNodes';
import {
    closeAllNodes,
    setupNodeHarnessGlobals,
} from '../../helpers/nodeHarness';
import { flush } from '../../helpers/watchedEntitiesHarness';

setupNodeHarnessGlobals();

/** Sends an event over the subscription the node opened for itself */
async function eventFor(
    kind: string,
    discovery: string,
    event: Record<string, unknown>,
) {
    const { node, subscribe } = await buildExposedNode(exposedNodeKind(kind));
    const [handler] = subscribe.mock.calls.find(
        ([, payload]) => payload.type === discovery,
    ) as Parameters<WebsocketAPI['subscribeMessage']>;
    handler(event as never);
    await flush();
    return node;
}

describe.each([
    ['sentence (trigger)', 'nodered/sentence'],
    ['webhook', 'nodered/webhook'],
])('%s events', function (kind, discovery) {
    afterEach(closeAllNodes);

    it('fires on its own event, which has no type', async function () {
        const node = await eventFor(kind, discovery, { data: {} });

        expect(node.send).toHaveBeenCalledOnce();
    });

    it.each(['action', 'device_trigger'])(
        'ignores an event of type %s',
        async function (type) {
            const node = await eventFor(kind, discovery, { type, data: {} });

            expect(node.send).not.toHaveBeenCalled();
        },
    );
});

describe('device trigger events', function () {
    afterEach(closeAllNodes);

    const fire = (event: Record<string, unknown>) =>
        eventFor('device (trigger)', 'nodered/device/trigger', event);

    it('fires on a device_trigger event', async function () {
        const node = await fire({ type: 'device_trigger', data: {} });

        expect(node.send).toHaveBeenCalledOnce();
    });

    it.each([{ type: 'action' }, {}])(
        'ignores an event with %o',
        async function (event) {
            const node = await fire({ ...event, data: {} });

            expect(node.send).not.toHaveBeenCalled();
        },
    );
});
