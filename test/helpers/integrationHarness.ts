import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { expect, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import ClientEvents from '../../src/common/events/ClientEvents';
import BidirectionalEntityIntegration from '../../src/common/integration/BidirectionalEntityIntegration';
import BidirectionalIntegration, {
    IntegrationMessage,
} from '../../src/common/integration/BidirectionalIntegration';
import EntityIntegration, {
    EntityIntegrationConstructor,
} from '../../src/common/integration/EntityIntegration';
import InputEntityIntegration from '../../src/common/integration/InputEntityIntegration';
import Integration, {
    IntegrationState,
    MessageType,
} from '../../src/common/integration/Integration';
import SensorEntityIntegration from '../../src/common/integration/SensorEntityIntegration';
import State from '../../src/common/State';
import Status from '../../src/common/status/Status';
import { EntityType, NO_VERSION } from '../../src/const';
import { setRED } from '../../src/globals';
import HomeAssistant from '../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../src/homeAssistant/Http';
import WebsocketAPI, { ClientEvent } from '../../src/homeAssistant/Websocket';
import { DeviceConfigNode } from '../../src/nodes/device-config';
import { EntityConfigNode } from '../../src/nodes/entity-config';
import { BaseNode, NodeDone } from '../../src/types/nodes';

const VERSION = '5.2.1';

export class TestIntegration extends BidirectionalIntegration<BaseNode> {
    protected getDiscoveryPayload(): IntegrationMessage {
        return { type: MessageType.SentenceTrigger };
    }

    protected debugToClient() {}

    async closeNode(removed: boolean, done: NodeDone) {
        await this.onNodeClose(removed, done);
    }
}

// Let pending promise callbacks run
export const flush = () => new Promise((resolve) => setImmediate(resolve));

export interface Kind {
    name: string;
    entityType?: EntityType;
    Integration?: new (
        props: EntityIntegrationConstructor,
    ) => EntityIntegration;
    // Whether registering opens a subscription
    subscribes: boolean;
}

export const nodeSubscription: Kind = {
    name: 'node subscription',
    subscribes: true,
};

export const kinds: Kind[] = [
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

export function createSetup(kind: Kind) {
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
    websocket.integrationFeatures = [];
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

export async function createRegistering(kind: Kind = nodeSubscription) {
    const setup = createSetup(kind);
    setup.integration.init();
    await flush();
    expect(setup.replies).toHaveLength(1);
    return setup;
}

export function setupGlobals() {
    const nodeApi = mock<NodeAPI>();
    nodeApi._.mockImplementation((key: string) => key);
    setRED(nodeApi);
}
