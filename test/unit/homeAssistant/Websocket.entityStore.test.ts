import { EventEmitter } from 'events';
import {
    Connection,
    createConnection,
    getUser,
    HassEvent,
} from 'home-assistant-js-websocket';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Websocket, {
    ClientEvent,
    WebsocketConfig,
} from '../../../src/homeAssistant/Websocket';

vi.mock('home-assistant-js-websocket', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    createConnection: vi.fn(),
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

describe('Websocket entity state store', function () {
    let eventBus: EventEmitter;
    let clientEvents: EventEmitter;
    let websocket: Websocket;
    let onEntityMessage!: (message: unknown) => void;

    const fullState = (state: string) => ({
        s: state,
        a: {},
        c: 'context',
        lc: 1700000000,
    });
    const update = (id: string, state: string) =>
        onEntityMessage({ c: { [id]: { '+': { s: state } } } });

    beforeEach(async function () {
        vi.clearAllMocks();
        onEntityMessage = undefined!;
        eventBus = new EventEmitter();
        clientEvents = new EventEmitter();
        vi.mocked(createConnection).mockResolvedValue({
            haVersion: '2026.12.0',
            addEventListener: clientEvents.on.bind(clientEvents),
            removeEventListener: clientEvents.off.bind(clientEvents),
            subscribeEvents: vi.fn().mockResolvedValue(vi.fn()),
            subscribeMessage: vi.fn((callback: (message: unknown) => void) => {
                onEntityMessage = callback;
                return Promise.resolve(vi.fn());
            }),
        } as unknown as Connection);
        vi.mocked(getUser).mockResolvedValue({ is_admin: true } as never);
        websocket = new Websocket(
            { host: 'http://localhost:8123' } as WebsocketConfig,
            eventBus,
        );
        await websocket.connect();
        await vi.waitFor(() => {
            if (!onEntityMessage) {
                throw new Error('Entity subscription not ready');
            }
        });
    });

    it('applies rapid messages separately and caches snapshots between reads', function () {
        const loaded = vi.fn();
        eventBus.on(ClientEvent.StatesLoaded, loaded);
        onEntityMessage({ a: { 'sensor.a': fullState('off') } });
        const before = websocket.getStates();
        expect(websocket.getStates()).toBe(before);
        update('sensor.a', 'on');
        expect(websocket.getState('sensor.a')?.state).toBe('on');
        update('sensor.a', 'off');
        expect(websocket.getState('sensor.a')?.state).toBe('off');
        expect(before['sensor.a'].state).toBe('off');
        expect(websocket.getStates()).not.toBe(before);
        expect(loaded).toHaveBeenCalledOnce();
    });

    it('sends distinct snapshots to listeners added after connection', function () {
        onEntityMessage({ a: { 'sensor.a': fullState('off') } });
        const updated = vi.fn();
        eventBus.on(ClientEvent.StatesUpdated, updated);
        update('sensor.a', 'on');
        update('sensor.a', 'off');
        expect(updated).toHaveBeenCalledTimes(2);
        expect(updated.mock.calls[0][0]['sensor.a'].state).toBe('on');
        expect(updated.mock.calls[1][0]['sensor.a'].state).toBe('off');
        expect(updated.mock.calls[0][0]).not.toBe(updated.mock.calls[1][0]);
    });

    it('handles removals and replaces the map after an empty update', function () {
        onEntityMessage({
            a: { 'sensor.a': fullState('on'), 'sensor.b': fullState('on') },
        });
        const before = websocket.getStates();
        onEntityMessage({ r: ['sensor.a'] });
        expect(websocket.getState('sensor.a')).toBeUndefined();
        expect(before['sensor.a'].state).toBe('on');
        onEntityMessage({ r: ['sensor.b'] });
        expect(websocket.getState('sensor.b')?.state).toBe('on');
        onEntityMessage({ a: { 'sensor.c': fullState('off') } });
        expect(websocket.getState('sensor.b')).toBeUndefined();
        expect(websocket.getState('sensor.c')?.state).toBe('off');
    });

    it('keeps state_changed reads current and preserves prior snapshots', function () {
        onEntityMessage({ a: { 'sensor.a': fullState('on') } });
        const before = websocket.getStates();
        const observed = vi.fn(() => websocket.getState('sensor.a')?.state);
        eventBus.on('ha_events:state_changed', observed);
        websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: 'sensor.a',
                new_state: {
                    entity_id: 'sensor.a',
                    state: 'off',
                    attributes: {},
                },
            },
        } as unknown as HassEvent);
        expect(observed).toHaveReturnedWith('off');
        expect(websocket.getStates()['sensor.a'].state).toBe('off');
        expect(before['sensor.a'].state).toBe('on');
    });

    it('forgets a removed entity before the store does', function () {
        onEntityMessage({
            a: { 'sensor.a': fullState('on'), 'sensor.b': fullState('on') },
        });
        const before = websocket.getStates();

        websocket.onClientEvents({
            event_type: 'state_changed',
            data: { entity_id: 'sensor.a', new_state: null },
        } as unknown as HassEvent);

        expect(websocket.getState('sensor.a')).toBeUndefined();
        expect(Object.keys(websocket.getStates())).toEqual(['sensor.b']);
        expect(before['sensor.a'].state).toBe('on');
    });

    it('ignores the removal of an entity it does not have', function () {
        websocket.states = {};

        websocket.onClientEvents({
            event_type: 'state_changed',
            data: { entity_id: 'sensor.gone', new_state: null },
        } as unknown as HassEvent);

        expect(websocket.getStates()).toEqual({});
    });

    it('clears pending state_changed updates when an incremental subscription update arrives', function () {
        onEntityMessage({ a: { 'sensor.a': fullState('on') } });
        websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: 'sensor.a',
                new_state: {
                    entity_id: 'sensor.a',
                    state: 'pending',
                    attributes: {},
                },
            },
        } as unknown as HassEvent);
        const pending = websocket.getStates();
        expect(pending['sensor.a'].state).toBe('pending');

        update('sensor.a', 'off');

        expect(websocket.getState('sensor.a')?.state).toBe('off');
        expect(websocket.getStates()['sensor.a'].state).toBe('off');
        expect(pending['sensor.a'].state).toBe('pending');
    });

    it('retains the last state during disconnect and replaces it on reconnect', function () {
        onEntityMessage({ a: { 'sensor.a': fullState('on') } });
        clientEvents.emit('disconnected');
        expect(websocket.isStatesLoaded).toBe(false);
        expect(websocket.getState('sensor.a')?.state).toBe('on');
        clientEvents.emit('ready');
        onEntityMessage({ a: { 'sensor.b': fullState('off') } });
        expect(websocket.isStatesLoaded).toBe(true);
        expect(websocket.getState('sensor.a')).toBeUndefined();
        expect(websocket.getState('sensor.b')?.state).toBe('off');
    });
});
