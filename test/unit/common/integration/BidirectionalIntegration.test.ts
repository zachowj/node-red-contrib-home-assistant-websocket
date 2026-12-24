import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import ClientEvents from '../../../../src/common/events/ClientEvents';
import BidirectionalIntegration, {
    IntegrationMessage,
} from '../../../../src/common/integration/BidrectionalIntegration';
import {
    IntegrationState,
    MessageType,
} from '../../../../src/common/integration/Integration';
import State from '../../../../src/common/State';
import Status from '../../../../src/common/status/Status';
import { NO_VERSION } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI, {
    ClientEvent,
} from '../../../../src/homeAssistant/Websocket';
import { BaseNode, NodeDone } from '../../../../src/types/nodes';

const VERSION = '5.2.1';

class TestIntegration extends BidirectionalIntegration<BaseNode> {
    protected getDiscoveryPayload(): IntegrationMessage {
        return { type: MessageType.SentenceTrigger };
    }

    protected debugToClient() {}

    async closeNode(removed: boolean, done: NodeDone) {
        await this.onNodeClose(removed, done);
    }
}

// Let pending promise callbacks run
const flush = () => new Promise((resolve) => setImmediate(resolve));

function createSetup() {
    const nodeEmitter = new EventEmitter();
    const error = vi.fn();
    const node = Object.assign(nodeEmitter, {
        error,
    }) as unknown as BaseNode;

    const websocket = mock<WebsocketAPI>();
    websocket.integrationVersion = VERSION;
    const replies: PromiseWithResolvers<() => Promise<void>>[] = [];
    websocket.subscribeMessage.mockImplementation(() => {
        const reply = Promise.withResolvers<() => Promise<void>>();
        replies.push(reply);
        return reply.promise;
    });
    const eventBus = new EventEmitter();
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus,
    });
    const state = mock<State>();
    Object.assign(state, { ready: Promise.resolve() });
    let closed = false;
    state.isClosed.mockImplementation(() => closed);
    nodeEmitter.on('close', () => {
        closed = true;
    });
    const status = mock<Status>();

    const integration = new TestIntegration({
        node,
        clientEvents: new ClientEvents({ node, emitter: eventBus }),
        homeAssistant,
        state,
    });
    integration.setStatus(status);

    return {
        error,
        integration,
        replies,
        status,
        websocket,
        async load() {
            websocket.integrationVersion = VERSION;
            eventBus.emit(ClientEvent.Integration, IntegrationState.Loaded);
            await flush();
        },
        async unload() {
            websocket.integrationVersion = NO_VERSION;
            eventBus.emit(ClientEvent.Integration, IntegrationState.Unloaded);
            await flush();
        },
        async close() {
            const done = vi.fn();
            nodeEmitter.emit('close', false, done);
            await flush();
            return done;
        },
        async reply(index: number) {
            const unsubscribe = vi.fn().mockResolvedValue(undefined);
            replies[index].resolve(unsubscribe);
            await flush();
            return unsubscribe;
        },
    };
}

async function createRegistering() {
    const setup = createSetup();
    setup.integration.init();
    await flush();
    expect(setup.replies).toHaveLength(1);
    return setup;
}

describe('BidirectionalIntegration', function () {
    beforeAll(function () {
        const nodeApi = mock<NodeAPI>();
        nodeApi._.mockImplementation((key: string) => key);
        setRED(nodeApi);
    });

    it('registers once and unsubscribes when the node closes', async function () {
        const setup = await createRegistering();

        const unsubscribe = await setup.reply(0);
        await setup.load();

        expect(setup.replies).toHaveLength(1);
        expect(setup.integration.isRegistered).toBe(true);

        await setup.close();

        expect(unsubscribe).toHaveBeenCalledOnce();
    });

    it('calls done once with no argument when unregistering succeeds', async function () {
        const setup = await createRegistering();
        const unsubscribe = await setup.reply(0);
        await setup.load();
        const done = vi.fn();

        await setup.integration.closeNode(false, done);

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(unsubscribe).toHaveBeenCalledOnce();
    });

    it('calls done once with the error when unregistering fails', async function () {
        const setup = await createRegistering();
        const unsubscribe = await setup.reply(0);
        await setup.load();
        const error = new Error('unregister failed');
        unsubscribe.mockRejectedValue(error);
        const done = vi.fn();

        await setup.integration.closeNode(false, done);

        expect(done).toHaveBeenCalledExactlyOnceWith(error);
    });

    it('calls done once without unregistering when the integration is not loaded', async function () {
        const setup = await createRegistering();
        const unsubscribe = await setup.reply(0);
        await setup.unload();
        const done = vi.fn();

        await setup.integration.closeNode(false, done);

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(unsubscribe).not.toHaveBeenCalled();
    });

    it('registers again after a reload', async function () {
        const setup = await createRegistering();
        await setup.reply(0);

        await setup.unload();
        await setup.load();
        await setup.reply(1);

        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(true);
    });

    it('keeps one subscription after reloads while registering', async function () {
        const setup = await createRegistering();

        for (let i = 0; i < 3; i++) {
            await setup.unload();
            await setup.load();
        }
        expect(setup.replies).toHaveLength(1);

        const first = await setup.reply(0);
        expect(first).toHaveBeenCalledOnce();
        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(false);

        const second = await setup.reply(1);
        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(true);
        expect(second).not.toHaveBeenCalled();

        await setup.close();
        expect(first).toHaveBeenCalledOnce();
        expect(second).toHaveBeenCalledOnce();
    });

    it('registers again when ending the outdated subscription fails', async function () {
        const setup = await createRegistering();
        await setup.unload();
        await setup.load();

        setup.replies[0].resolve(
            vi.fn().mockRejectedValue({
                code: 'not_found',
                message: 'Not found',
            }),
        );
        await flush();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
        expect(setup.error).not.toHaveBeenCalled();
    });

    it('registers again without an error when the outdated registration fails', async function () {
        const setup = await createRegistering();
        await setup.unload();
        await setup.load();

        setup.replies[0].reject({ code: 'unknown', message: 'Not loaded' });
        await flush();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
        expect(setup.error).not.toHaveBeenCalled();
        expect(setup.status.setFailed).not.toHaveBeenCalled();
    });

    it('waits for the next load when unloaded while registering', async function () {
        const setup = await createRegistering();
        await setup.unload();

        const first = await setup.reply(0);

        expect(first).toHaveBeenCalledOnce();
        expect(setup.replies).toHaveLength(1);
        expect(setup.integration.isRegistered).toBe(false);

        await setup.load();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
    });

    it('unsubscribes when the node closes while registering', async function () {
        const setup = await createRegistering();
        await setup.unload();
        await setup.load();

        const done = await setup.close();
        const unsubscribe = await setup.reply(0);

        expect(done).toHaveBeenCalled();
        expect(unsubscribe).toHaveBeenCalledOnce();
        expect(setup.replies).toHaveLength(1);
        expect(setup.integration.isRegistered).toBe(false);
        expect(setup.status.setSuccess).not.toHaveBeenCalled();
    });

    it('reports a failed registration and can register later', async function () {
        const setup = await createRegistering();

        setup.replies[0].reject({ code: 'unknown', message: 'Nope' });
        await flush();

        expect(setup.error).toHaveBeenCalledWith(
            'Error registering entity. Error Message: "Nope"',
        );
        expect(setup.status.setFailed).toHaveBeenCalledWith(
            'home-assistant.status.error_registering',
        );

        await setup.load();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
    });
});
