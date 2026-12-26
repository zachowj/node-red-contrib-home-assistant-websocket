import { EventEmitter } from 'events';
import { Connection, HassEvent } from 'home-assistant-js-websocket';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Websocket, {
    ClientState,
    WebsocketConfig,
} from '../../../src/homeAssistant/Websocket';

// '*' stands for a subscription to every event type
const ALL = '*';

describe('Websocket subscribeEvents', function () {
    let eventBus: EventEmitter;
    let websocket: Websocket;
    // Live subscriptions by event type, and their callbacks
    let active: Map<string, number>;
    let callbacks: Map<string, (event: HassEvent) => void>;

    function activeTypes() {
        return [...active.entries()]
            .filter(([, count]) => count > 0)
            .map(([type, count]) => (count === 1 ? type : `${type} x${count}`))
            .sort();
    }

    beforeEach(function () {
        eventBus = new EventEmitter();
        websocket = new Websocket({} as WebsocketConfig, eventBus);
        websocket.connectionState = ClientState.Connected;
        active = new Map();
        callbacks = new Map();
        websocket.client = {
            subscribeEvents: vi.fn(
                async (callback: (event: HassEvent) => void, type?: string) => {
                    const key = type ?? ALL;
                    active.set(key, (active.get(key) ?? 0) + 1);
                    callbacks.set(key, callback);
                    return vi.fn(async () => {
                        active.set(key, (active.get(key) ?? 0) - 1);
                    });
                },
            ),
        } as unknown as Connection;
    });

    it('subscribes to each type, plus state_changed and tag_scanned', async function () {
        await websocket.subscribeEvents({ a: 'call_service', b: 'my_event' });

        expect(activeTypes()).toEqual([
            'call_service',
            'my_event',
            'state_changed',
            'tag_scanned',
        ]);
    });

    it('subscribes to a type used by several nodes once', async function () {
        await websocket.subscribeEvents({ a: 'my_event', b: 'my_event' });

        expect(activeTypes()).toEqual([
            'my_event',
            'state_changed',
            'tag_scanned',
        ]);
    });

    it('only subscribes to new types and drops unused ones', async function () {
        await websocket.subscribeEvents({ a: 'call_service', b: 'my_event' });
        vi.mocked(websocket.client.subscribeEvents).mockClear();

        await websocket.subscribeEvents({ b: 'my_event', c: 'other' });

        expect(websocket.client.subscribeEvents).toHaveBeenCalledOnce();
        expect(activeTypes()).toEqual([
            'my_event',
            'other',
            'state_changed',
            'tag_scanned',
        ]);
    });

    it('keeps state_changed and tag_scanned with no events: all nodes', async function () {
        await websocket.subscribeEvents({ a: 'my_event' });

        await websocket.subscribeEvents({});

        expect(activeTypes()).toEqual(['state_changed', 'tag_scanned']);
    });

    it('switches to one subscription for all events', async function () {
        await websocket.subscribeEvents({ a: 'my_event' });

        await websocket.subscribeEvents({ a: 'my_event', b: '__ALL__' });

        expect(activeTypes()).toEqual([ALL]);
    });

    it('does nothing when already subscribed to all events', async function () {
        await websocket.subscribeEvents({ a: '__ALL__' });
        vi.mocked(websocket.client.subscribeEvents).mockClear();

        await websocket.subscribeEvents({ a: '__ALL__', b: 'my_event' });

        expect(websocket.client.subscribeEvents).not.toHaveBeenCalled();
        expect(activeTypes()).toEqual([ALL]);
    });

    it('switches back to single types when the all events node goes', async function () {
        await websocket.subscribeEvents({ a: '__ALL__', b: 'my_event' });

        await websocket.subscribeEvents({ b: 'my_event' });

        expect(activeTypes()).toEqual([
            'my_event',
            'state_changed',
            'tag_scanned',
        ]);
    });

    it('passes events on to the event bus', async function () {
        const onType = vi.fn();
        const onAll = vi.fn();
        eventBus.on('ha_events:my_event', onType);
        eventBus.on('ha_events:all', onAll);
        await websocket.subscribeEvents({ a: 'my_event' });

        callbacks.get('my_event')?.({
            event_type: 'my_event',
            data: { value: 1 },
        } as unknown as HassEvent);

        const event = expect.objectContaining({
            event_type: 'my_event',
            event: { value: 1 },
        });
        expect(onType).toHaveBeenCalledExactlyOnceWith(event);
        expect(onAll).toHaveBeenCalledExactlyOnceWith(event);
    });

    it('passes events from the all events subscription on to the event bus', async function () {
        const onType = vi.fn();
        eventBus.on('ha_events:my_event', onType);
        await websocket.subscribeEvents({ a: '__ALL__' });

        callbacks.get(ALL)?.({
            event_type: 'my_event',
            data: { value: 1 },
        } as unknown as HassEvent);

        expect(onType).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ event: { value: 1 } }),
        );
    });

    it('handles overlapping updates to single types', async function () {
        await Promise.all([
            websocket.subscribeEvents({ a: 'my_event' }),
            websocket.subscribeEvents({ a: 'my_event', b: 'other' }),
        ]);

        expect(activeTypes()).toEqual([
            'my_event',
            'other',
            'state_changed',
            'tag_scanned',
        ]);
    });

    // A partial deploy starts several events: all nodes while connected, and
    // each calls subscribeEvents() without awaiting
    describe('overlapping calls', function () {
        it('two all events nodes starting together subscribe once', async function () {
            await Promise.all([
                websocket.subscribeEvents({ a: '__ALL__' }),
                websocket.subscribeEvents({ a: '__ALL__', b: '__ALL__' }),
            ]);

            expect(activeTypes()).toEqual([ALL]);
        });

        it('all events overlapping a single type ends with one subscription', async function () {
            await Promise.all([
                websocket.subscribeEvents({ a: '__ALL__' }),
                websocket.subscribeEvents({ a: '__ALL__', b: 'my_event' }),
            ]);

            expect(activeTypes()).toEqual([ALL]);
        });

        it('all events removed while its subscription is pending', async function () {
            await Promise.all([
                websocket.subscribeEvents({ a: '__ALL__' }),
                websocket.subscribeEvents({ b: 'my_event' }),
            ]);

            expect(activeTypes()).toEqual([
                'my_event',
                'state_changed',
                'tag_scanned',
            ]);
        });

        it('a type removed while its subscription is pending', async function () {
            await Promise.all([
                websocket.subscribeEvents({ a: 'my_event' }),
                websocket.subscribeEvents({}),
            ]);

            expect(activeTypes()).toEqual(['state_changed', 'tag_scanned']);
        });

        it('two all events nodes removed after starting together', async function () {
            await Promise.all([
                websocket.subscribeEvents({ a: '__ALL__' }),
                websocket.subscribeEvents({ a: '__ALL__', b: '__ALL__' }),
            ]);

            await websocket.subscribeEvents({});

            expect(activeTypes()).toEqual(['state_changed', 'tag_scanned']);
        });

        it('applies only the latest list once the running update ends', async function () {
            await Promise.all([
                websocket.subscribeEvents({ a: 'call_service' }),
                websocket.subscribeEvents({ b: 'my_event' }),
                websocket.subscribeEvents({ c: 'other' }),
            ]);

            expect(websocket.client.subscribeEvents).not.toHaveBeenCalledWith(
                expect.any(Function),
                'my_event',
            );
            expect(activeTypes()).toEqual([
                'other',
                'state_changed',
                'tag_scanned',
            ]);
        });
    });
});
