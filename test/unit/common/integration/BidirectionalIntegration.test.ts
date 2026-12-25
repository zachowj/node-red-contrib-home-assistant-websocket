import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import ClientEvents from '../../../../src/common/events/ClientEvents';
import BidirectionalEntityIntegration from '../../../../src/common/integration/BidirectionalEntityIntegration';
import BidirectionalIntegration, {
    IntegrationMessage,
} from '../../../../src/common/integration/BidrectionalIntegration';
import EntityIntegration, {
    EntityIntegrationConstructor,
} from '../../../../src/common/integration/EntityIntegration';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import Integration, {
    IntegrationState,
    MessageType,
} from '../../../../src/common/integration/Integration';
import SensorEntityIntegration from '../../../../src/common/integration/SensorEntityIntegration';
import State from '../../../../src/common/State';
import Status from '../../../../src/common/status/Status';
import { EntityType, NO_VERSION } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI, {
    ClientEvent,
} from '../../../../src/homeAssistant/Websocket';
import { DeviceConfigNode } from '../../../../src/nodes/device-config';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import {
    BaseNode,
    NodeDone,
    ServerNodeConfig,
} from '../../../../src/types/nodes';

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

interface Kind {
    name: string;
    entityType?: EntityType;
    Integration?: new (
        props: EntityIntegrationConstructor,
    ) => EntityIntegration;
    // Whether registering opens a subscription
    subscribes: boolean;
}

const nodeSubscription: Kind = { name: 'node subscription', subscribes: true };

const kinds: Kind[] = [
    {
        name: 'sensor',
        entityType: EntityType.Sensor,
        Integration: SensorEntityIntegration,
        subscribes: false,
    },
    {
        name: 'bidirectional entity',
        entityType: EntityType.Switch,
        Integration: BidirectionalEntityIntegration,
        subscribes: true,
    },
    {
        name: 'input entity',
        entityType: EntityType.Number,
        Integration: InputEntityIntegration,
        subscribes: true,
    },
    nodeSubscription,
];

function createSetup(kind: Kind) {
    const nodeEmitter = new EventEmitter();
    const error = vi.fn();
    const warn = vi.fn();
    const node = Object.assign(nodeEmitter, {
        id: 'node_id',
        error,
        warn,
        debug: vi.fn(),
        context: () => mock<ReturnType<BaseNode['context']>>(),
        config: {
            server: 'server_1',
            entityType: kind.entityType,
            haConfig: [],
            resend: true,
        },
    }) as unknown as EntityConfigNode;

    const websocket = mock<WebsocketAPI>();
    websocket.integrationVersion = VERSION;
    // One for each registration sent, in order
    const replies: PromiseWithResolvers<any>[] = [];
    const pendingReply = () => {
        const reply = Promise.withResolvers<any>();
        replies.push(reply);
        return reply.promise;
    };
    websocket.subscribeMessage.mockImplementation(pendingReply);
    websocket.send.mockImplementation((message: any) =>
        message.type === MessageType.Discovery && !message.remove
            ? pendingReply()
            : Promise.resolve(undefined as never),
    );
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
    const deviceEmitter = new EventEmitter();
    const deviceConfigNode = Object.assign(deviceEmitter, {
        id: 'device_config_node',
        error,
        debug: vi.fn(),
        config: { id: 'device_1', name: 'Kitchen device' },
    }) as unknown as DeviceConfigNode;
    const clientEvents = new ClientEvents({ node, emitter: eventBus });
    const props = { clientEvents, homeAssistant, state };

    let integration: Integration;
    if (kind.Integration) {
        const entity = new kind.Integration({
            ...props,
            entityConfigNode: node,
            deviceConfigNode,
        });
        node.integration = entity;
        integration = entity;
    } else {
        integration = new TestIntegration({ ...props, node });
    }
    integration.setStatus(status);

    return {
        error,
        homeAssistant,
        integration,
        replies,
        state,
        status,
        warn,
        websocket,
        emit(state: IntegrationState) {
            eventBus.emit(ClientEvent.Integration, state);
        },
        async disconnect() {
            websocket.integrationVersion = NO_VERSION;
            eventBus.emit(ClientEvent.Close);
            await flush();
        },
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
        async close(removed = false) {
            const done = vi.fn();
            nodeEmitter.emit('close', removed, done);
            await flush();
            return done;
        },
        async closeDevice(removed: boolean) {
            const done = vi.fn();
            deviceEmitter.emit('close', removed, done);
            await flush();
            return done;
        },
        async reply(index: number) {
            const unsubscribe = vi.fn().mockResolvedValue(undefined);
            replies[index].resolve(kind.subscribes ? unsubscribe : undefined);
            await flush();
            return unsubscribe;
        },
    };
}

async function createRegistering(kind: Kind = nodeSubscription) {
    const setup = createSetup(kind);
    setup.integration.init();
    await flush();
    expect(setup.replies).toHaveLength(1);
    return setup;
}

// A real status, with the node that shows it
function createNodeStatus() {
    const node = Object.assign(new EventEmitter(), {
        status: vi.fn(),
    }) as unknown as BaseNode;
    const status = new Status({ config: {} as ServerNodeConfig, node });

    return {
        status,
        shown: vi.mocked(node.status),
        close: () => node.emit('close'),
    };
}

const shownAs = (key: string) =>
    expect.objectContaining({ text: expect.stringContaining(key) });

function setupGlobals() {
    const nodeApi = mock<NodeAPI>();
    nodeApi._.mockImplementation((key: string) => key);
    setRED(nodeApi);
}

describe.each(kinds)('registering: $name', function (kind) {
    beforeAll(setupGlobals);

    // How many of the unsubscribes a subscribing kind gets were called
    function expectUnsubscribed(
        unsubscribe: ReturnType<typeof vi.fn>,
        times: number,
    ) {
        expect(unsubscribe).toHaveBeenCalledTimes(kind.subscribes ? times : 0);
    }

    it('registers again after a reload', async function () {
        const setup = await createRegistering(kind);
        await setup.reply(0);

        await setup.unload();
        await setup.load();
        await setup.reply(1);

        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(true);
    });

    it('ends with one registration after reloads while registering', async function () {
        const setup = await createRegistering(kind);

        for (let i = 0; i < 3; i++) {
            await setup.unload();
            await setup.load();
        }
        expect(setup.replies).toHaveLength(1);

        const first = await setup.reply(0);
        expectUnsubscribed(first, 1);
        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(false);

        const second = await setup.reply(1);
        expect(setup.replies).toHaveLength(2);
        expect(setup.integration.isRegistered).toBe(true);
        expect(second).not.toHaveBeenCalled();
    });

    it('registers again without an error when the outdated registration fails', async function () {
        const setup = await createRegistering(kind);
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
        const setup = await createRegistering(kind);
        await setup.unload();

        const first = await setup.reply(0);

        expectUnsubscribed(first, 1);
        expect(setup.replies).toHaveLength(1);
        expect(setup.integration.isRegistered).toBe(false);
        expect(setup.status.setSuccess).not.toHaveBeenCalled();

        await setup.load();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
    });

    it('stays unregistered when closed while registering', async function () {
        const setup = await createRegistering(kind);

        const done = await setup.close();
        const unsubscribe = await setup.reply(0);

        expect(done).toHaveBeenCalledWith();
        expectUnsubscribed(unsubscribe, 1);
        expect(setup.replies).toHaveLength(1);
        expect(setup.integration.isRegistered).toBe(false);
        expect(setup.homeAssistant.entityRefCount).toBe(0);
        expect(setup.status.setSuccess).not.toHaveBeenCalled();
    });

    it('says nothing about a failure that arrives after close', async function () {
        const setup = await createRegistering(kind);
        await setup.close();

        setup.replies[0].reject({ code: 'unknown', message: 'Nope' });
        await flush();

        expect(setup.error).not.toHaveBeenCalled();
        expect(setup.status.setFailed).not.toHaveBeenCalled();
    });

    it('reports a failed registration and can register later', async function () {
        const setup = await createRegistering(kind);

        setup.replies[0].reject(new Error('Nope'));
        await flush();

        expect(setup.error).toHaveBeenCalledWith(
            kind.Integration
                ? 'Error registering entity. Error Message: Nope'
                : 'Error registering entity. Error Message: "Nope"',
        );
        expect(setup.status.setFailed).toHaveBeenCalledWith(
            'home-assistant.status.error_registering',
        );

        await setup.load();
        await setup.reply(1);

        expect(setup.integration.isRegistered).toBe(true);
    });
});

describe.each(kinds)('statuses: $name', function (kind) {
    beforeAll(setupGlobals);

    it('drops a status when its node closes', async function () {
        const setup = await createRegistering(kind);
        const closing = createNodeStatus();
        const staying = createNodeStatus();
        setup.integration.setStatus(closing.status);
        setup.integration.setStatus(staying.status);

        closing.close();
        await setup.reply(0);

        expect(closing.shown).not.toHaveBeenCalled();
        expect(staying.shown).toHaveBeenCalledWith(
            shownAs('home-assistant.status.registered'),
        );
    });

    it('shows a status added after success as registered', async function () {
        const setup = await createRegistering(kind);
        await setup.reply(0);
        const late = createNodeStatus();

        setup.integration.setStatus(late.status);

        expect(late.shown).toHaveBeenCalledExactlyOnceWith(
            shownAs('home-assistant.status.registered'),
        );
    });

    it('shows a status added after a failed registration that failure', async function () {
        const setup = await createRegistering(kind);
        setup.replies[0].reject(new Error('Nope'));
        await flush();
        const late = createNodeStatus();

        setup.integration.setStatus(late.status);

        expect(late.shown).toHaveBeenCalledExactlyOnceWith(
            shownAs('home-assistant.status.error_registering'),
        );
    });

    it('shows a status added after "not installed" that error', async function () {
        const setup = await createRegistering(kind);
        await setup.reply(0);
        await setup.unload();
        setup.websocket.integrationVersion = NO_VERSION;
        setup.emit(IntegrationState.Loaded);
        await flush();
        const late = createNodeStatus();

        setup.integration.setStatus(late.status);

        expect(late.shown).toHaveBeenCalledExactlyOnceWith(
            shownAs('home-assistant.status.error'),
        );
    });

    it('replays nothing before the first outcome', async function () {
        const setup = await createRegistering(kind);
        const late = createNodeStatus();

        setup.integration.setStatus(late.status);

        expect(late.shown).not.toHaveBeenCalled();
    });

    it.each(['unload', 'disconnect'] as const)(
        'replays nothing after %s',
        async function (event) {
            const setup = await createRegistering(kind);
            await setup.reply(0);
            await setup[event]();
            const late = createNodeStatus();

            setup.integration.setStatus(late.status);

            expect(late.shown).not.toHaveBeenCalled();
        },
    );
});

const entityKinds = kinds.filter((kind) => kind.Integration);
const removeMessage = expect.objectContaining({
    type: MessageType.Discovery,
    node_id: 'node_id',
    remove: true,
});

describe.each(entityKinds)(
    'removing while registering: $name',
    function (kind) {
        beforeAll(setupGlobals);

        it('sends the remove message without waiting for the reply', async function () {
            const setup = await createRegistering(kind);

            const done = await setup.close(true);

            expect(setup.websocket.send).toHaveBeenCalledWith(removeMessage);
            expect(done).toHaveBeenCalledWith();

            const unsubscribe = await setup.reply(0);
            expect(unsubscribe).toHaveBeenCalledTimes(kind.subscribes ? 1 : 0);
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });

        it('sends the device removal when the device config is deleted', async function () {
            const setup = await createRegistering(kind);

            const done = await setup.closeDevice(true);

            expect(setup.websocket.send).toHaveBeenCalledWith({
                type: MessageType.RemoveDevice,
                node_id: 'device_config_node',
            });
            expect(done).toHaveBeenCalledWith();
        });

        it('keeps the entity when the node closes without being deleted', async function () {
            const setup = await createRegistering(kind);

            await setup.close();
            await setup.closeDevice(false);

            expect(setup.websocket.send).not.toHaveBeenCalledWith(
                removeMessage,
            );
            expect(setup.websocket.send).not.toHaveBeenCalledWith(
                expect.objectContaining({ type: MessageType.RemoveDevice }),
            );
        });

        it('keeps the subscription when a registered node closes without being deleted', async function () {
            const setup = await createRegistering(kind);
            const unsubscribe = await setup.reply(0);

            await setup.close();

            expect(unsubscribe).not.toHaveBeenCalled();
            expect(setup.websocket.send).not.toHaveBeenCalledWith(
                removeMessage,
            );
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });

        it('does not retry without the stored state after close', async function () {
            const setup = createSetup(kind);
            setup.state.getLastPayload.mockReturnValue({ state: 'abc' });
            setup.state.isEnabled.mockReturnValue(true);
            setup.integration.init();
            await flush();
            await setup.close(true);

            setup.replies[0].reject({
                code: 'invalid_format',
                message: 'Nope',
            });
            await flush();

            expect(setup.replies).toHaveLength(1);
            expect(setup.warn).not.toHaveBeenCalled();
            expect(setup.state.setLastPayload).not.toHaveBeenCalled();
            expect(setup.error).not.toHaveBeenCalled();
        });

        it('does not retry when closed while the stored state is dropped', async function () {
            const setup = createSetup(kind);
            setup.state.getLastPayload.mockReturnValue({ state: 'abc' });
            setup.state.isEnabled.mockReturnValue(true);
            const stored = Promise.withResolvers<void>();
            setup.state.setLastPayload.mockReturnValue(stored.promise);
            setup.integration.init();
            await flush();

            setup.replies[0].reject({
                code: 'invalid_format',
                message: 'Nope',
            });
            await flush();
            await setup.close(true);
            stored.resolve();
            await flush();

            expect(setup.replies).toHaveLength(1);
            expect(setup.error).not.toHaveBeenCalled();
        });
    },
);

describe('BidirectionalIntegration', function () {
    beforeAll(setupGlobals);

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
});
