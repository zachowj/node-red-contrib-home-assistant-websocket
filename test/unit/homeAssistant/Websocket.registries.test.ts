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
    subscribeDeviceRegistry,
    subscribeFloorRegistry,
    subscribeLabelRegistry,
} from '../../../src/homeAssistant/collections';
import Websocket, {
    ClientEvent,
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

function replaceStates(websocket: Websocket, states: HassEntityStates) {
    websocket.onEntityStates(new Map(Object.entries(states)), {
        replace: true,
        changed: new Map(),
    });
}

// The registry callback a collection was subscribed with
function registryCallback(subscribe: unknown) {
    return vi.mocked(subscribe as (...args: unknown[]) => void).mock
        .calls[0][1] as (data: unknown) => void;
}

describe('Websocket registries loaded', function () {
    let eventBus: EventEmitter;
    let websocket: Websocket;
    let registriesLoaded: ReturnType<typeof vi.fn<() => void>>;

    // Each piece of data that has to arrive before everything counts as loaded
    const loaders: Record<string, () => void | Promise<void>> = {
        areas: () => registryCallback(subscribeAreaRegistry)([]),
        devices: () => registryCallback(subscribeDeviceRegistry)([]),
        entities: () => websocket.onClientEntityRegistry([]),
        floors: () => registryCallback(subscribeFloorRegistry)([]),
        labels: () => registryCallback(subscribeLabelRegistry)([]),
        states: () =>
            replaceStates(websocket, {
                'sun.sun': { entity_id: 'sun.sun', state: 'above_horizon' },
            } as unknown as HassEntityStates),
        services: () =>
            websocket.onClientServices({
                light: {},
            } as unknown as HassServices),
        running: () =>
            websocket.onClientConfigUpdate({
                components: [],
                state: 'RUNNING',
            } as unknown as HassConfig),
    };

    async function load(...names: string[]) {
        for (const name of names) {
            await loaders[name]();
        }
    }

    beforeEach(async function () {
        vi.clearAllMocks();
        vi.mocked(createConnection).mockResolvedValue({
            haVersion: '2026.12.0',
            addEventListener: vi.fn(),
            subscribeEvents: vi.fn().mockResolvedValue(vi.fn()),
        } as unknown as Connection);
        vi.mocked(getUser).mockResolvedValue({ is_admin: true } as never);
        eventBus = new EventEmitter();
        registriesLoaded = vi.fn<() => void>();
        eventBus.on(ClientEvent.RegistriesLoaded, registriesLoaded);
        websocket = new Websocket(
            {
                host: 'http://localhost:8123',
                access_token: 'token',
            } as WebsocketConfig,
            eventBus,
        );

        await websocket.connect();
        // The registries are subscribed after the integration event
        await vi.waitFor(() => {
            if (!vi.mocked(subscribeLabelRegistry).mock.calls.length) {
                throw new Error('registries not subscribed yet');
            }
        });
    });

    it.each(Object.keys(loaders))(
        'counts as loaded only once %s arrives last',
        async function (last) {
            await load(...Object.keys(loaders).filter((name) => name !== last));

            expect(websocket.isAllRegistriesLoaded).toBe(false);
            expect(registriesLoaded).not.toHaveBeenCalled();

            await load(last);

            expect(websocket.isAllRegistriesLoaded).toBe(true);
            expect(registriesLoaded).toHaveBeenCalledOnce();
        },
    );

    it('does not count an empty states update', async function () {
        await load('areas', 'devices', 'entities', 'floors', 'labels');
        await load('services', 'running');
        replaceStates(websocket, {});

        expect(websocket.isAllRegistriesLoaded).toBe(false);
    });

    it('waits for Home Assistant to finish starting', async function () {
        await load('areas', 'devices', 'entities', 'floors', 'labels');
        await load('states', 'services');
        await websocket.onClientConfigUpdate({
            components: [],
            state: 'STARTING',
        } as unknown as HassConfig);

        expect(websocket.isAllRegistriesLoaded).toBe(false);
    });

    it('updates a registry later without loading again', async function () {
        const onAreas = vi.fn();
        eventBus.on(HaEvent.AreaRegistryUpdated, onAreas);
        await load(...Object.keys(loaders));
        const areas = [{ area_id: 'kitchen', name: 'Kitchen' }];

        registryCallback(subscribeAreaRegistry)(areas);

        expect(websocket.areas).toEqual(areas);
        expect(onAreas).toHaveBeenLastCalledWith(areas);
        expect(registriesLoaded).toHaveBeenCalledOnce();
    });
});
