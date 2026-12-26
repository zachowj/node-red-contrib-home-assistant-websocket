import { EventEmitter } from 'events';
import {
    Connection,
    createConnection,
    getUser,
    HassConfig,
    HassEntityStates,
    HassServices,
} from 'home-assistant-js-websocket';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HaEvent } from '../../../src/homeAssistant';
import {
    subscribeAreaRegistry,
    subscribeFloorRegistry,
} from '../../../src/homeAssistant/collections';
import { startHeartbeat } from '../../../src/homeAssistant/heartbeat';
import Websocket, {
    ClientEvent,
    ClientState,
    WebsocketConfig,
} from '../../../src/homeAssistant/Websocket';

vi.mock('home-assistant-js-websocket', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    createConnection: vi.fn(),
    getEntityStatesStore: vi.fn(() => ({ subscribe: vi.fn() })),
    getUser: vi.fn(),
    subscribeConfig: vi.fn(),
    subscribeServices: vi.fn(),
}));

vi.mock('../../../src/homeAssistant/collections', () => ({
    subscribeAreaRegistry: vi.fn(),
    subscribeDeviceRegistry: vi.fn(),
    subscribeEntityRegistry: vi.fn(),
    subscribeFloorRegistry: vi.fn(),
    subscribeLabelRegistry: vi.fn(),
}));

vi.mock('../../../src/homeAssistant/heartbeat', () => ({
    startHeartbeat: vi.fn(),
}));

function replaceStates(websocket: Websocket, states: HassEntityStates) {
    websocket.onEntityStates(new Map(Object.entries(states)), {
        replace: true,
        changed: new Map(),
    });
}

const states = {
    'sun.sun': { entity_id: 'sun.sun', state: 'above_horizon' },
} as unknown as HassEntityStates;
const services = { light: {} } as unknown as HassServices;
const running = {
    components: [],
    state: 'RUNNING',
} as unknown as HassConfig;

describe('Websocket reconnecting', function () {
    let eventBus: EventEmitter;
    let websocket: Websocket;
    let clientListeners: Record<string, (data?: unknown) => void>;
    let stopHeartbeat: ReturnType<typeof vi.fn>;

    function config(overrides: Partial<WebsocketConfig> = {}) {
        return {
            host: 'http://localhost:8123',
            access_token: 'token',
            ...overrides,
        } as WebsocketConfig;
    }

    async function connect(overrides: Partial<WebsocketConfig> = {}) {
        websocket = new Websocket(config(overrides), eventBus);
        await websocket.connect();
    }

    beforeEach(function () {
        vi.clearAllMocks();
        clientListeners = {};
        stopHeartbeat = vi.fn();
        vi.mocked(startHeartbeat).mockReturnValue(stopHeartbeat);
        vi.mocked(createConnection).mockResolvedValue({
            haVersion: '2026.12.0',
            addEventListener: vi.fn(
                (name: string, listener: (data?: unknown) => void) => {
                    clientListeners[name] = listener;
                },
            ),
            close: vi.fn(),
            subscribeEvents: vi.fn().mockResolvedValue(vi.fn()),
        } as unknown as Connection);
        vi.mocked(getUser).mockResolvedValue({ is_admin: true } as never);
        eventBus = new EventEmitter();
    });

    async function becomeReady() {
        replaceStates(websocket, states);
        websocket.onClientServices(services);
        await websocket.onClientConfigUpdate(running);
    }

    it('is connected and listens to client events after connecting', async function () {
        const onOpen = vi.fn();
        eventBus.on(ClientEvent.Open, onOpen);

        await connect();

        expect(websocket.isConnected).toBe(true);
        expect(onOpen).toHaveBeenCalledOnce();
        expect(Object.keys(clientListeners)).toEqual([
            'ready',
            'disconnected',
            'reconnect-error',
        ]);
    });

    it('forgets states, services and running when the connection drops', async function () {
        await connect();
        await becomeReady();
        expect(websocket.isStatesLoaded).toBe(true);
        expect(websocket.isHomeAssistantRunning).toBe(true);
        const onClose = vi.fn();
        eventBus.on(ClientEvent.Close, onClose);

        clientListeners.disconnected();

        expect(websocket.connectionState).toBe(ClientState.Disconnected);
        expect(websocket.isConnected).toBe(false);
        expect(websocket.isStatesLoaded).toBe(false);
        expect(websocket.isHomeAssistantRunning).toBe(false);
        expect(onClose).toHaveBeenCalledOnce();
    });

    it('emits StatesLoaded, ServicesLoaded and Running again after a reconnect', async function () {
        await connect();
        await becomeReady();
        clientListeners.disconnected();
        const onStates = vi.fn();
        const onServices = vi.fn();
        const onRunning = vi.fn();
        eventBus.on(ClientEvent.StatesLoaded, onStates);
        eventBus.on(ClientEvent.ServicesLoaded, onServices);
        eventBus.on(ClientEvent.Running, onRunning);

        clientListeners.ready();
        await becomeReady();

        expect(websocket.isConnected).toBe(true);
        expect(onStates).toHaveBeenCalledOnce();
        expect(onServices).toHaveBeenCalledOnce();
        expect(onRunning).toHaveBeenCalledOnce();
    });

    it('emits Ready only after states and services reload on a reconnect', async function () {
        await connect();
        await becomeReady();
        clientListeners.disconnected();
        const onReady = vi.fn();
        eventBus.on(ClientEvent.Ready, onReady);

        clientListeners.ready();
        await Promise.resolve();
        expect(onReady).not.toHaveBeenCalled();

        await becomeReady();
        await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    });

    it('replaces the states with the ones after a reconnect', async function () {
        await connect();
        await becomeReady();
        clientListeners.disconnected();
        clientListeners.ready();

        replaceStates(websocket, {
            'light.kitchen': { entity_id: 'light.kitchen', state: 'on' },
        } as unknown as HassEntityStates);

        expect(websocket.getState('light.kitchen')?.state).toBe('on');
        expect(websocket.getState('sun.sun')).toBeUndefined();
    });

    it('resets the integration version on close and on a new connection', async function () {
        await connect();
        websocket.integrationVersion = '1.2.3';
        clientListeners.disconnected();
        expect(websocket.integrationVersion).not.toBe('1.2.3');

        websocket.integrationVersion = '1.2.3';
        clientListeners.ready();
        expect(websocket.integrationVersion).not.toBe('1.2.3');
    });

    it('settles waiters for the integration with false when the connection drops', async function () {
        await connect();
        const waiter = websocket.waitForIntegration();

        clientListeners.disconnected();

        await expect(waiter).resolves.toBe(false);
    });

    it('emits Error and resets when reconnecting fails', async function () {
        await connect();
        await becomeReady();
        const onError = vi.fn();
        const onClose = vi.fn();
        eventBus.on(ClientEvent.Error, onError);
        eventBus.on(ClientEvent.Close, onClose);

        clientListeners['reconnect-error']({ code: 'boom' });

        expect(onError).toHaveBeenCalledWith({ code: 'boom' });
        expect(onClose).toHaveBeenCalledOnce();
        expect(websocket.connectionState).toBe(ClientState.Disconnected);
        expect(websocket.isStatesLoaded).toBe(false);
    });

    it('goes to Connecting when the event bus announces a connection attempt', async function () {
        await connect();
        clientListeners.disconnected();

        eventBus.emit(ClientEvent.Connecting);

        expect(websocket.connectionState).toBe(ClientState.Connecting);
    });

    describe('after a reconnect', function () {
        function registryCallback(subscribe: unknown) {
            return vi.mocked(subscribe as (...args: unknown[]) => void).mock
                .calls[0][1] as (data: unknown) => void;
        }

        async function connectWithRegistries() {
            await connect();
            await vi.waitFor(() =>
                expect(subscribeFloorRegistry).toHaveBeenCalled(),
            );
        }

        it('keeps the last states readable but not loaded until new ones arrive', async function () {
            await connect();
            await becomeReady();

            clientListeners.disconnected();

            expect(websocket.isStatesLoaded).toBe(false);
            expect(websocket.getState('sun.sun')?.state).toBe('above_horizon');
        });

        it('ignores an empty states update after a reconnect', async function () {
            await connect();
            await becomeReady();
            clientListeners.disconnected();
            clientListeners.ready();
            const onStatesLoaded = vi.fn();
            eventBus.on(ClientEvent.StatesLoaded, onStatesLoaded);

            replaceStates(websocket, {});

            expect(websocket.isStatesLoaded).toBe(false);
            expect(onStatesLoaded).not.toHaveBeenCalled();
            expect(websocket.getState('sun.sun')?.state).toBe('above_horizon');

            const next = {
                'light.new': { entity_id: 'light.new', state: 'on' },
            } as unknown as HassEntityStates;
            websocket.onEntityStates(new Map(Object.entries(next)), {
                replace: false,
                changed: new Map([['light.new', undefined]]),
            });
            expect(websocket.getState('sun.sun')).toBeUndefined();
            expect(websocket.getState('light.new')?.state).toBe('on');
            expect(onStatesLoaded).toHaveBeenCalledOnce();
        });

        it('takes a registry update from the same subscription after a reconnect', async function () {
            await connectWithRegistries();
            const onAreas = vi.fn();
            eventBus.on(HaEvent.AreaRegistryUpdated, onAreas);
            const areaCallback = registryCallback(subscribeAreaRegistry);
            areaCallback([{ area_id: 'old' }]);
            clientListeners.disconnected();
            clientListeners.ready();
            const areas = [{ area_id: 'kitchen' }];

            areaCallback(areas);

            expect(websocket.areas).toEqual(areas);
            expect(onAreas).toHaveBeenLastCalledWith(areas);
            expect(onAreas).toHaveBeenCalledTimes(2);
        });

        it('replaces the entity registry with the one after a reconnect', async function () {
            await connect();
            websocket.onClientEntityRegistry([
                { entity_id: 'light.old' },
            ] as never);
            clientListeners.disconnected();
            clientListeners.ready();

            websocket.onClientEntityRegistry([
                { entity_id: 'light.new' },
            ] as never);

            expect([...websocket.entities.keys()]).toEqual(['light.new']);
        });
    });

    describe('heartbeat', function () {
        it('does not start without an interval', async function () {
            await connect();

            expect(startHeartbeat).not.toHaveBeenCalled();
        });

        it('starts on open, stops on close and restarts on reconnect', async function () {
            await connect({ heartbeatInterval: 30 });
            expect(startHeartbeat).toHaveBeenCalledOnce();

            clientListeners.disconnected();
            expect(stopHeartbeat).toHaveBeenCalledOnce();

            clientListeners.ready();
            expect(startHeartbeat).toHaveBeenCalledTimes(2);
        });

        it('stops the old heartbeat before starting another one on open', async function () {
            await connect({ heartbeatInterval: 30 });

            clientListeners.ready();

            expect(stopHeartbeat).toHaveBeenCalledOnce();
            expect(startHeartbeat).toHaveBeenCalledTimes(2);
        });

        it('stops when closed by the node', async function () {
            await connect({ heartbeatInterval: 30 });

            websocket.close();

            expect(stopHeartbeat).toHaveBeenCalledOnce();
        });
    });
});
