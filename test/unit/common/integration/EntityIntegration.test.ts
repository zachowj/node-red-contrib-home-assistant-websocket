import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { NodeEvent } from '../../../../src/common/events/Events';
import BidirectionalEntityIntegration, {
    HaEventMessage,
} from '../../../../src/common/integration/BidirectionalEntityIntegration';
import EntityIntegration from '../../../../src/common/integration/EntityIntegration';
import {
    IntegrationState,
    MessageType,
} from '../../../../src/common/integration/Integration';
import State from '../../../../src/common/State';
import Status from '../../../../src/common/status/Status';
import { EntityType, NO_VERSION } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import { HaEvent } from '../../../../src/homeAssistant';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI, {
    ClientEvent,
} from '../../../../src/homeAssistant/Websocket';
import { DeviceConfigNode } from '../../../../src/nodes/device-config';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import { NodeDone } from '../../../../src/types/nodes';

type CloseHandler = (removed: boolean, done: NodeDone) => Promise<void>;

// Let pending promise callbacks run
const flush = () => new Promise((resolve) => setImmediate(resolve));

interface SetupOptions {
    integrationVersion?: string;
    withDevice?: boolean;
    entityType?: EntityType;
}

function createSetup({
    integrationVersion = '5.2.1',
    withDevice = false,
    entityType = EntityType.Sensor,
}: SetupOptions = {}) {
    const state = mock<State>();
    Object.assign(state, { ready: Promise.resolve() });
    state.isClosed.mockReturnValue(false);
    const entityConfigNode = mock<EntityConfigNode>();
    entityConfigNode.id = 'entity_config_node';
    entityConfigNode.config = {
        server: 'server_1',
        entityType,
        haConfig: [{ property: 'name', value: 'Kitchen' }],
    } as unknown as EntityConfigNode['config'];
    entityConfigNode.context.mockReturnValue(mock());

    let deviceConfigNode: DeviceConfigNode | undefined;
    if (withDevice) {
        deviceConfigNode = mock<DeviceConfigNode>();
        deviceConfigNode.id = 'device_config_node';
        deviceConfigNode.config = {
            id: 'device_1',
            name: 'Kitchen device',
            hwVersion: '1.0',
            manufacturer: 'Acme',
            model: 'K1',
            swVersion: '2.0',
        } as DeviceConfigNode['config'];
    }

    const websocket = mock<WebsocketAPI>();
    websocket.integrationVersion = integrationVersion;
    const clientEvents = new EventEmitter();
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus: new EventEmitter(),
    });
    const status = mock<Status>();
    const props = {
        clientEvents: {
            addListeners: (
                context: unknown,
                listeners: [string, (...args: unknown[]) => void][],
            ) => {
                listeners.forEach(([event, handler]) =>
                    clientEvents.on(event, handler.bind(context)),
                );
            },
        } as never,
        homeAssistant,
        state,
        entityConfigNode,
        deviceConfigNode,
    };

    return {
        clientEvents,
        deviceConfigNode,
        entityConfigNode,
        homeAssistant,
        props,
        state,
        status,
        websocket,
    };
}

type Setup = ReturnType<typeof createSetup>;

async function start<T extends EntityIntegration>(
    setup: Setup,
    Integration: new (props: Setup['props']) => T,
) {
    const integration = new Integration(setup.props);
    setup.entityConfigNode.integration = integration;
    integration.setStatus(setup.status);
    await integration.init();
    // init() doesn't wait for the registration
    await flush();
    return integration;
}

function closeHandler(node: EntityConfigNode | DeviceConfigNode) {
    const call = vi
        .mocked(node.on)
        .mock.calls.find(([event]) => event === NodeEvent.Close);
    return call?.[1] as unknown as CloseHandler;
}

const removeDiscovery = {
    type: MessageType.Discovery,
    server_id: 'server_1',
    node_id: 'entity_config_node',
    component: EntityType.Sensor,
    remove: true,
};

describe('EntityIntegration', function () {
    beforeAll(function () {
        const nodeApi = mock<NodeAPI>();
        nodeApi._.mockImplementation((key: string) => key);
        setRED(nodeApi);
    });

    describe('registration', function () {
        it('registers with the device info and no stored state', async function () {
            const setup = createSetup({ withDevice: true });

            const integration = await start(setup, EntityIntegration);

            expect(setup.websocket.send).toHaveBeenCalledExactlyOnceWith({
                type: MessageType.Discovery,
                server_id: 'server_1',
                node_id: 'entity_config_node',
                config: { name: 'Kitchen' },
                component: EntityType.Sensor,
                remove: undefined,
                device_info: {
                    id: 'device_1',
                    hw_version: '1.0',
                    name: 'Kitchen device',
                    manufacturer: 'Acme',
                    model: 'K1',
                    sw_version: '2.0',
                },
            });
            expect(setup.status.setSuccess).toHaveBeenCalledWith(
                'home-assistant.status.registered',
            );
            expect(integration.isRegistered).toBe(true);
            expect(setup.homeAssistant.entityRefCount).toBe(1);
        });

        it('fails when the companion is not installed', async function () {
            const setup = createSetup({ integrationVersion: NO_VERSION });
            const integration = await start(setup, EntityIntegration);

            setup.clientEvents.emit(
                ClientEvent.Integration,
                IntegrationState.Loaded,
            );
            await flush();

            expect(setup.websocket.send).not.toHaveBeenCalled();
            expect(setup.entityConfigNode.error).toHaveBeenCalledWith(
                expect.stringContaining('custom integration needs to be'),
            );
            expect(setup.status.setFailed).toHaveBeenCalledWith(
                'home-assistant.status.error',
            );
            expect(integration.isRegistered).toBe(false);
        });

        it('does not register again while registered', async function () {
            const setup = createSetup();
            await start(setup, EntityIntegration);

            setup.clientEvents.emit(
                ClientEvent.Integration,
                IntegrationState.Loaded,
            );
            await flush();

            expect(setup.websocket.send).toHaveBeenCalledOnce();
        });

        it('holds one entity ref across reconnects', async function () {
            const setup = createSetup();
            const integration = await start(setup, EntityIntegration);

            setup.clientEvents.emit(ClientEvent.Close);
            setup.clientEvents.emit(
                ClientEvent.Integration,
                IntegrationState.Loaded,
            );
            await flush();

            expect(setup.websocket.send).toHaveBeenCalledTimes(2);
            expect(integration.isRegistered).toBe(true);
            expect(setup.homeAssistant.entityRefCount).toBe(1);
        });
    });

    describe('state updates', function () {
        it('sends only the values that are set', async function () {
            const setup = createSetup();
            const integration = await start(setup, EntityIntegration);
            setup.websocket.send.mockClear();

            const payload = await integration.updateStateAndAttributes(
                'on',
                undefined,
                false,
            );

            // This entity type doesn't take `available`
            const expected = {
                type: MessageType.Entity,
                server_id: 'server_1',
                node_id: 'entity_config_node',
                state: 'on',
            };
            expect(payload).toEqual(expected);
            expect(setup.websocket.send).toHaveBeenCalledExactlyOnceWith(
                expected,
            );
        });
    });

    describe('when the entity config node closes', function () {
        it('unregisters the entity when the node is removed', async function () {
            const setup = createSetup();
            const integration = await start(setup, EntityIntegration);
            setup.websocket.send.mockClear();
            const done = vi.fn();

            await closeHandler(setup.entityConfigNode)(true, done);

            expect(setup.websocket.send).toHaveBeenCalledExactlyOnceWith(
                removeDiscovery,
            );
            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(integration.isRegistered).toBe(false);
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });

        it('keeps the entity on a redeploy', async function () {
            const setup = createSetup();
            const integration = await start(setup, EntityIntegration);
            setup.websocket.send.mockClear();
            const done = vi.fn();

            await closeHandler(setup.entityConfigNode)(false, done);

            expect(setup.websocket.send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(integration.isRegistered).toBe(false);
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });

        it('logs a failed unregister and still closes', async function () {
            const setup = createSetup();
            await start(setup, EntityIntegration);
            setup.websocket.send.mockRejectedValue('Connection lost');
            const done = vi.fn();

            await closeHandler(setup.entityConfigNode)(true, done);

            expect(setup.entityConfigNode.error).toHaveBeenCalledWith(
                'Error unregistering entity. Error Message: Connection lost',
            );
            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });

        it('sends nothing when the entity was never registered', async function () {
            const setup = createSetup({ integrationVersion: NO_VERSION });
            await start(setup, EntityIntegration);
            const done = vi.fn();

            await closeHandler(setup.entityConfigNode)(true, done);

            expect(setup.websocket.send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });
    });

    describe('when the device config node closes', function () {
        it('removes the device when the node is removed', async function () {
            const setup = createSetup({ withDevice: true });
            await start(setup, EntityIntegration);
            setup.websocket.send.mockClear();
            const done = vi.fn();

            await closeHandler(setup.deviceConfigNode!)(true, done);

            expect(setup.websocket.send).toHaveBeenCalledExactlyOnceWith({
                type: MessageType.RemoveDevice,
                node_id: 'device_config_node',
            });
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it.each([
            { name: 'on a redeploy', removed: false, version: '5.2.1' },
            {
                name: 'for a companion older than 1.1',
                removed: true,
                version: '1.0.0',
            },
        ])('keeps the device $name', async function ({ removed, version }) {
            const setup = createSetup({
                withDevice: true,
                integrationVersion: version,
            });
            await start(setup, EntityIntegration);
            setup.websocket.send.mockClear();
            const done = vi.fn();

            await closeHandler(setup.deviceConfigNode!)(removed, done);

            expect(setup.websocket.send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it('logs a failed removal and still closes', async function () {
            const setup = createSetup({ withDevice: true });
            await start(setup, EntityIntegration);
            setup.websocket.send.mockRejectedValue('Connection lost');
            const done = vi.fn();

            await closeHandler(setup.deviceConfigNode!)(true, done);

            expect(setup.deviceConfigNode!.error).toHaveBeenCalledWith(
                'Error removing device. Error Message: Connection lost',
            );
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });
    });
});

describe('BidirectionalEntityIntegration', function () {
    beforeAll(function () {
        const nodeApi = mock<NodeAPI>();
        nodeApi._.mockImplementation((key: string) => key);
        setRED(nodeApi);
    });

    async function startSwitch(options: SetupOptions = {}) {
        const setup = createSetup({
            entityType: EntityType.Switch,
            ...options,
        });
        const unsubscribe = vi.fn(async () => {});
        setup.websocket.subscribeMessage.mockResolvedValue(unsubscribe);
        setup.state.isEnabled.mockReturnValue(true);
        const integration = await start(setup, BidirectionalEntityIntegration);
        return { ...setup, integration, unsubscribe };
    }

    // The discovery subscription's callback for messages from Home Assistant
    function haEvent(setup: Setup, evt: Partial<HaEventMessage>) {
        const callback = setup.websocket.subscribeMessage.mock.calls[0][0];
        callback(evt as HaEventMessage);
    }

    describe('registration', function () {
        it('subscribes with the enabled state', async function () {
            const setup = await startSwitch();

            expect(setup.websocket.subscribeMessage).toHaveBeenCalledOnce();
            expect(
                setup.websocket.subscribeMessage.mock.calls[0][1],
            ).toMatchObject({
                type: MessageType.Discovery,
                component: EntityType.Switch,
                config: { name: 'Kitchen' },
                state: true,
            });
            expect(setup.websocket.subscribeMessage.mock.calls[0][2]).toEqual({
                resubscribe: false,
            });
            expect(setup.status.setSuccess).toHaveBeenCalledWith(
                'home-assistant.status.registered',
            );
            expect(setup.integration.isRegistered).toBe(true);
        });

        it('does not subscribe when the companion is not installed', async function () {
            const setup = await startSwitch({ integrationVersion: NO_VERSION });

            setup.clientEvents.emit(
                ClientEvent.Integration,
                IntegrationState.Loaded,
            );
            await flush();

            expect(setup.websocket.subscribeMessage).not.toHaveBeenCalled();
            expect(setup.integration.isRegistered).toBe(false);
        });

        it('fails when the subscription is rejected', async function () {
            const setup = createSetup({ entityType: EntityType.Switch });
            setup.websocket.subscribeMessage.mockRejectedValue(
                new Error('Rejected'),
            );

            const integration = await start(
                setup,
                BidirectionalEntityIntegration,
            );

            expect(setup.status.setFailed).toHaveBeenCalledWith(
                'home-assistant.status.error_registering',
            );
            expect(setup.entityConfigNode.error).toHaveBeenCalledWith(
                'Error registering entity. Error Message: Rejected',
            );
            expect(integration.isRegistered).toBe(false);
        });
    });

    describe('when the entity config node closes', function () {
        it('unsubscribes before unregistering', async function () {
            const setup = await startSwitch();
            const done = vi.fn();

            await closeHandler(setup.entityConfigNode)(true, done);

            expect(setup.unsubscribe).toHaveBeenCalledOnce();
            expect(setup.websocket.send).toHaveBeenCalledExactlyOnceWith({
                ...removeDiscovery,
                component: EntityType.Switch,
            });
            expect(setup.unsubscribe.mock.invocationCallOrder[0]).toBeLessThan(
                setup.websocket.send.mock.invocationCallOrder[0],
            );
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it('closes with the error when unsubscribing fails', async function () {
            const setup = await startSwitch();
            const error = new Error('Unsubscribe failed');
            setup.unsubscribe.mockRejectedValue(error);
            const done = vi.fn();

            await closeHandler(setup.entityConfigNode)(true, done);

            expect(setup.websocket.send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(error);
            expect(setup.integration.isRegistered).toBe(false);
            expect(setup.homeAssistant.entityRefCount).toBe(0);
        });
    });

    describe('updating Home Assistant', function () {
        it('sends the given state', async function () {
            const setup = await startSwitch();

            await setup.integration.updateHomeAssistant(false);

            expect(setup.websocket.send).toHaveBeenCalledExactlyOnceWith({
                type: MessageType.Entity,
                server_id: 'server_1',
                node_id: 'entity_config_node',
                state: false,
            });
        });

        it('sends the enabled state when none is given', async function () {
            const setup = await startSwitch();

            await setup.integration.updateHomeAssistant();

            expect(setup.websocket.send).toHaveBeenCalledWith(
                expect.objectContaining({ state: true }),
            );
        });

        it('sends nothing when the companion is not installed', async function () {
            const setup = await startSwitch({ integrationVersion: NO_VERSION });

            await setup.integration.updateHomeAssistant(false);

            expect(setup.websocket.send).not.toHaveBeenCalled();
        });
    });

    describe('messages from Home Assistant', function () {
        it('passes on an automation trigger', async function () {
            const setup = await startSwitch();
            const data = { output_path: '0', message: { payload: 'go' } };

            haEvent(setup, { type: HaEvent.AutomationTriggered, data });

            expect(setup.entityConfigNode.emit).toHaveBeenCalledWith(
                HaEvent.AutomationTriggered,
                data,
            );
        });

        it.each([
            { name: 'a state change', type: HaEvent.StateChanged },
            { name: 'one without a type, as before 0.20.0', type: undefined },
        ])('stores and sends back $name', async function ({ type }) {
            const setup = await startSwitch();

            haEvent(setup, { type, state: false } as HaEventMessage);
            await flush();

            expect(setup.state.setEnabled).toHaveBeenCalledWith(false);
            expect(setup.entityConfigNode.emit).toHaveBeenCalledWith(
                HaEvent.StateChanged,
                { state: false, changed: true },
            );
            expect(setup.websocket.send).toHaveBeenCalledOnce();
        });

        it('reports a state that did not change', async function () {
            const setup = await startSwitch();

            haEvent(setup, { type: HaEvent.StateChanged, state: true });

            expect(setup.entityConfigNode.emit).toHaveBeenCalledWith(
                HaEvent.StateChanged,
                { state: true, changed: false },
            );
        });

        it('logs a failure to send the state back', async function () {
            const setup = await startSwitch();
            setup.websocket.send.mockRejectedValue(new Error('Lost'));

            haEvent(setup, { type: HaEvent.StateChanged, state: false });
            await flush();

            expect(setup.entityConfigNode.error).toHaveBeenCalledWith(
                'Error updating entity. Error Message: Lost',
            );
        });
    });
});
