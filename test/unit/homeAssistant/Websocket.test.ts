import { EventEmitter } from 'events';
import {
    Connection,
    ERR_CONNECTION_LOST,
    HassConfig,
    HassEntityStates,
    HassEvent,
} from 'home-assistant-js-websocket';
import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ClientEvents from '../../../src/common/events/ClientEvents';
import { NO_VERSION } from '../../../src/const';
import { setRED } from '../../../src/globals';
import { Credentials } from '../../../src/homeAssistant';
import Websocket, {
    ClientEvent,
    ClientState,
    WebsocketConfig,
} from '../../../src/homeAssistant/Websocket';
import EditorContext from '../../../src/nodes/config-server/EditorContext';
import { HassEntityRegistryEntry } from '../../../src/types/home-assistant';
import { ServerNode } from '../../../src/types/nodes';
import packageVersion from '../../../src/version';
import { replaceStates } from '../../helpers/replaceStates';
import { translateKey } from '../../helpers/translate';

function entity(id: string, state: string) {
    return { entity_id: id, state, attributes: { list: [1] } };
}

setRED({ _: translateKey } as unknown as NodeAPI);

describe('Websocket state access', function () {
    let websocket: Websocket;
    let eventBus: EventEmitter;

    beforeEach(function () {
        eventBus = new EventEmitter();
        websocket = new Websocket({} as WebsocketConfig, eventBus);
        websocket.states = {
            'sensor.a': entity('sensor.a', 'on'),
        } as unknown as HassEntityStates;
    });

    it('returns the cached objects without copying', function () {
        expect(websocket.getStates()).toBe(websocket.states);
        expect(websocket.getState('sensor.a')).toBe(
            websocket.states['sensor.a'],
        );
    });

    it('caches snapshots and updates single-entity reads before emitting', function () {
        const before = websocket.getStates();
        const newState = entity('sensor.a', 'off');
        const listener = vi.fn(() => {
            expect(websocket.getState('sensor.a')).toBe(newState);
            expect(websocket.getStates()['sensor.a']).toBe(newState);
        });
        eventBus.on('ha_events:state_changed', listener);

        websocket.onClientEvents({
            event_type: 'state_changed',
            data: { entity_id: 'sensor.a', new_state: newState },
        } as unknown as HassEvent);

        expect(websocket.getState('sensor.a')).toBe(newState);
        const after = websocket.getStates();
        expect(after).not.toBe(before);
        expect(websocket.getStates()).toBe(after);
        expect(before['sensor.a'].state).toBe('on');
        expect(listener).toHaveBeenCalledOnce();
    });

    it('combines multiple updates without changing subscription maps or snapshots', function () {
        const initialStates = {
            'sensor.a': entity('sensor.a', 'on'),
            'sensor.b': entity('sensor.b', 'on'),
        } as unknown as HassEntityStates;
        replaceStates(websocket, initialStates);
        const before = websocket.getStates();

        for (const [id, state] of [
            ['sensor.a', 'off'],
            ['sensor.b', 'off'],
            ['sensor.a', 'unavailable'],
        ]) {
            websocket.onClientEvents({
                event_type: 'state_changed',
                data: { entity_id: id, new_state: entity(id, state) },
            } as unknown as HassEvent);
        }

        expect(initialStates['sensor.a'].state).toBe('on');
        expect(initialStates['sensor.b'].state).toBe('on');
        expect(before).toEqual(initialStates);
        expect(before).not.toBe(initialStates);
        expect(websocket.getState('sensor.a')?.state).toBe('unavailable');
        expect(websocket.getState('sensor.b')?.state).toBe('off');
        const after = websocket.getStates();
        expect(after['sensor.a'].state).toBe('unavailable');
        expect(after['sensor.b'].state).toBe('off');
        expect(websocket.states).toBe(after);
        expect(before['sensor.a'].state).toBe('on');

        websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: 'sensor.a',
                new_state: entity('sensor.a', 'on'),
            },
        } as unknown as HassEvent);
        expect(after['sensor.a'].state).toBe('unavailable');
        expect(websocket.getStates()['sensor.a'].state).toBe('on');
    });

    it('exposes new entities before and after snapshot materialization', function () {
        const before = websocket.getStates();
        const newState = entity('sensor.new', 'on');

        websocket.onClientEvents({
            event_type: 'state_changed',
            data: { entity_id: 'sensor.new', new_state: newState },
        } as unknown as HassEvent);

        expect(websocket.getState('sensor.new')).toBe(newState);
        expect(before['sensor.new']).toBeUndefined();
        const after = websocket.getStates();
        expect(after['sensor.new']).toBe(newState);
        expect(before['sensor.new']).toBeUndefined();
        expect(websocket.getState('sensor.new')).toBe(newState);
    });

    it('discards pending updates when a new subscription map arrives', function () {
        const eventBus = new EventEmitter();
        const received = vi.fn();
        eventBus.on(ClientEvent.StatesUpdated, received);
        websocket = new Websocket({} as WebsocketConfig, eventBus);
        const first = {
            'sensor.a': entity('sensor.a', 'on'),
            'sensor.b': entity('sensor.b', 'on'),
        } as unknown as HassEntityStates;
        replaceStates(websocket, first);
        websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: 'sensor.a',
                new_state: entity('sensor.a', 'off'),
            },
        } as unknown as HassEvent);
        const before = websocket.getStates();
        websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: 'sensor.b',
                new_state: entity('sensor.b', 'off'),
            },
        } as unknown as HassEvent);

        const replacement = {
            'sensor.a': entity('sensor.a', 'idle'),
        } as unknown as HassEntityStates;
        replaceStates(websocket, replacement);

        expect(websocket.getStates()).toEqual(replacement);
        expect(received).toHaveBeenLastCalledWith(replacement);
        expect(websocket.getState('sensor.a')?.state).toBe('idle');
        expect(websocket.getState('sensor.b')).toBeUndefined();
        expect(before['sensor.a'].state).toBe('off');
        expect(before['sensor.b'].state).toBe('on');
    });

    it('discards pending updates when the public states map is replaced', function () {
        websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: 'sensor.a',
                new_state: entity('sensor.a', 'off'),
            },
        } as unknown as HassEvent);
        const replacement = {
            'sensor.b': entity('sensor.b', 'on'),
        } as unknown as HassEntityStates;
        websocket.states = replacement;

        expect(websocket.getStates()).toBe(replacement);
        expect(websocket.getState('sensor.a')).toBeUndefined();
        expect(websocket.getState('sensor.b')).toBe(replacement['sensor.b']);
    });

    it('keeps global context synchronized with entity subscription updates', function () {
        const eventBus = new EventEmitter();
        const contextSet = vi.fn();
        const globalContext = {
            get: vi.fn(),
            set: contextSet,
        };
        const node = Object.assign(new EventEmitter(), {
            config: { name: 'server' },
            context: () => ({ global: globalContext }),
            error: vi.fn(),
        }) as unknown as ServerNode<Credentials>;
        const clientEvents = new ClientEvents({ node, emitter: eventBus });
        const editorContext = new EditorContext(node, clientEvents);

        const websocket = new Websocket({} as WebsocketConfig, eventBus);
        const initialStates = {
            'sensor.a': entity('sensor.a', 'on'),
        } as unknown as HassEntityStates;
        const updatedStates = {
            ...initialStates,
            'sensor.a': entity('sensor.a', 'off'),
        } as unknown as HassEntityStates;

        replaceStates(websocket, initialStates);
        websocket.onClientEvents({
            event_type: 'state_changed',
            data: {
                entity_id: 'sensor.a',
                new_state: entity('sensor.a', 'pending'),
            },
        } as unknown as HassEvent);

        expect(contextSet).toHaveBeenLastCalledWith(
            'homeassistant.server.states',
            initialStates,
        );
        expect(initialStates['sensor.a'].state).toBe('on');

        replaceStates(websocket, updatedStates);

        expect(editorContext).toBeInstanceOf(EditorContext);
        expect(contextSet).toHaveBeenLastCalledWith(
            'homeassistant.server.states',
            updatedStates,
        );
    });

    it('replaces the entity registry and drops removed entities', function () {
        const registryEntry = (id: string) =>
            ({ entity_id: id }) as HassEntityRegistryEntry;

        websocket.onClientEntityRegistry([
            registryEntry('sensor.a'),
            registryEntry('sensor.b'),
        ]);
        const before = websocket.getEntities();

        websocket.onClientEntityRegistry([registryEntry('sensor.a')]);

        expect(websocket.getEntity('sensor.b')).toBeUndefined();
        expect(websocket.getEntity('sensor.a')).toBeDefined();
        expect(websocket.getEntities()).not.toBe(before);
        expect(before.has('sensor.b')).toBe(true);
    });
});

describe('Websocket send errors', function () {
    function connectedWebsocket(rejection: unknown) {
        const websocket = new Websocket(
            {} as WebsocketConfig,
            new EventEmitter(),
        );
        websocket.connectionState = ClientState.Connected;
        websocket.client = {
            sendMessagePromise: vi.fn().mockRejectedValue(rejection),
        } as unknown as Connection;
        return websocket;
    }

    it.each([
        {
            name: 'in-flight request when the connection drops',
            rejection: {
                type: 'result',
                success: false,
                error: {
                    code: ERR_CONNECTION_LOST,
                    message: 'Connection lost',
                },
            },
        },
        {
            name: 'queued request when reconnecting fails',
            rejection: ERR_CONNECTION_LOST,
        },
    ])(
        'rejects a lost connection as an API error: $name',
        async function ({ rejection }) {
            await expect(
                connectedWebsocket(rejection).send({ type: 'test' }),
            ).rejects.toEqual({
                code: ERR_CONNECTION_LOST,
                message: 'Connection lost',
            });
        },
    );

    it('passes API errors through unchanged', async function () {
        const apiError = { code: 'invalid_format', message: 'Not a number' };

        await expect(
            connectedWebsocket(apiError).send({ type: 'test' }),
        ).rejects.toBe(apiError);
    });
});

describe('Websocket integration handshake', function () {
    type Reply = (message: { contrib_version?: string }) => unknown;

    function rejectWith(code: string): never {
        throw Object.assign(new Error(code), { code });
    }
    const unknownCommand = () => rejectWith('unknown_command');

    /** An integration with nodered/info */
    const newIntegration = (
        reply: object = { version: '6.1.0', features: ['values'] },
    ) => ({ 'nodered/info': () => reply });

    /** An integration from before nodered/info */
    const oldIntegration = (version = '4.2.4') => ({
        'nodered/info': unknownCommand,
        'nodered/version': () => version,
    });

    function fakeHomeAssistant(commands: Record<string, Reply>) {
        const eventBus = new EventEmitter();
        const websocket = new Websocket({} as WebsocketConfig, eventBus);
        websocket.connectionState = ClientState.Connected;
        const sendMessagePromise = vi.fn(async (message: { type: string }) =>
            (commands[message.type] ?? unknownCommand)(message),
        );
        websocket.client = {
            sendMessagePromise,
        } as unknown as Connection;
        const sent = () => sendMessagePromise.mock.calls.map(([m]) => m);
        return { websocket, eventBus, sent };
    }

    async function loadConfig(websocket: Websocket) {
        await websocket.onClientConfigUpdate({
            components: ['nodered'],
            state: 'NOT_RUNNING',
        } as unknown as HassConfig);
    }

    it('learns the version and features from nodered/info', async function () {
        const { websocket, sent } = fakeHomeAssistant(newIntegration());

        await loadConfig(websocket);

        expect(sent()).toEqual([
            {
                type: 'nodered/info',
                contrib_version: packageVersion,
                features: [],
            },
        ]);
        expect(websocket.integrationVersion).toBe('6.1.0');
        expect(websocket.integrationFeatures).toEqual(['values']);
    });

    it('ignores unknown keys in the reply', async function () {
        const { websocket } = fakeHomeAssistant(
            newIntegration({
                version: '6.1.0',
                features: ['values'],
                instance_id: 'abc',
            }),
        );

        await loadConfig(websocket);

        expect(websocket.integrationVersion).toBe('6.1.0');
        expect(websocket.integrationFeatures).toEqual(['values']);
    });

    it('asks an integration without nodered/info for its version, with no features', async function () {
        const { websocket, sent } = fakeHomeAssistant(oldIntegration());

        await loadConfig(websocket);

        expect(sent().slice(1)).toEqual([
            { type: 'nodered/version' },
            { type: 'nodered/version', contrib_version: packageVersion },
        ]);
        expect(websocket.integrationVersion).toBe('4.2.4');
        expect(websocket.integrationFeatures).toEqual([]);
    });

    it('loads the integration when the announcement is rejected', async function () {
        const { websocket } = fakeHomeAssistant({
            'nodered/version': (message) =>
                message.contrib_version
                    ? rejectWith('invalid_format')
                    : '4.2.3',
        });

        await loadConfig(websocket);

        expect(websocket.integrationVersion).toBe('4.2.3');
    });

    it('does not fall back on another error', async function () {
        const { websocket, sent } = fakeHomeAssistant({
            'nodered/info': () => rejectWith('unauthorized'),
        });

        await loadConfig(websocket);

        expect(sent()).toHaveLength(1);
        expect(websocket.integrationVersion).toBe(NO_VERSION);
    });

    it('lets nodered/info through to a companion that is too old', async function () {
        const { websocket } = fakeHomeAssistant(newIntegration());
        websocket.createIntegrationEvent('loaded', '5.0.0');

        await expect(
            websocket.send({ type: 'nodered/info' }),
        ).resolves.toBeDefined();
    });

    it('has the features before announcing the integration', async function () {
        const { websocket, eventBus } = fakeHomeAssistant(newIntegration());
        let featuresWhenAnnounced: readonly string[] | undefined;
        eventBus.on('integration', () => {
            featuresWhenAnnounced = websocket.integrationFeatures;
        });

        await loadConfig(websocket);

        expect(featuresWhenAnnounced).toEqual(['values']);
    });

    it('keeps the features of a loaded event that arrives during the handshake', async function () {
        const { websocket } = fakeHomeAssistant({
            ...oldIntegration(),
            'nodered/version': () => {
                websocket.createIntegrationEvent('loaded', '6.1.0', ['values']);
                return '6.1.0';
            },
        });

        await loadConfig(websocket);

        expect(websocket.integrationFeatures).toEqual(['values']);
    });

    describe('after the handshake', function () {
        let websocket: Websocket;

        beforeEach(async function () {
            ({ websocket } = fakeHomeAssistant(newIntegration()));
            await loadConfig(websocket);
        });

        it('forgets the features on unload', function () {
            websocket.createIntegrationEvent('unloaded');

            expect(websocket.integrationFeatures).toEqual([]);
        });

        it('forgets the features on disconnect', function () {
            websocket.onClientClose();

            expect(websocket.integrationFeatures).toEqual([]);
        });

        it('takes the features of a reloaded integration from the loaded event', function () {
            websocket.createIntegrationEvent('unloaded');

            websocket.createIntegrationEvent('loaded', '6.2.0', [
                'values',
                'light',
            ]);

            expect(websocket.integrationFeatures).toEqual(['values', 'light']);
        });

        it('has no features after reloading an older integration', function () {
            websocket.createIntegrationEvent('unloaded');

            websocket.createIntegrationEvent('loaded', '5.2.0');

            expect(websocket.integrationFeatures).toEqual([]);
        });
    });
});

describe('Websocket waitForIntegration', function () {
    const TIMEOUT = 1000;
    let websocket: Websocket;

    function loaded(version = '5.1.0') {
        websocket.createIntegrationEvent('loaded', version);
    }

    async function running() {
        await websocket.onClientConfigUpdate({
            components: [],
            state: 'RUNNING',
        } as unknown as HassConfig);
    }

    beforeEach(function () {
        vi.useFakeTimers();
        websocket = new Websocket({} as WebsocketConfig, new EventEmitter());
        websocket.connectionState = ClientState.Connected;
        return () => {
            vi.useRealTimers();
        };
    });

    it('resolves true right away when the integration is loaded', async function () {
        loaded();

        await expect(websocket.waitForIntegration(TIMEOUT)).resolves.toBe(true);
    });

    it('resolves false right away when not connected', async function () {
        websocket.connectionState = ClientState.Disconnected;

        await expect(websocket.waitForIntegration(TIMEOUT)).resolves.toBe(
            false,
        );
    });

    it('waits for the integration to load after Home Assistant is running', async function () {
        await running();
        const result = websocket.waitForIntegration(TIMEOUT);

        vi.advanceTimersByTime(TIMEOUT / 2);
        loaded();

        await expect(result).resolves.toBe(true);
    });

    it('resolves false when the grace period after running ends', async function () {
        await running();
        const result = websocket.waitForIntegration(TIMEOUT);

        vi.advanceTimersByTime(TIMEOUT);

        await expect(result).resolves.toBe(false);
    });

    it('does not wait once the grace period after running is over', async function () {
        await running();
        vi.advanceTimersByTime(TIMEOUT);

        await expect(websocket.waitForIntegration(TIMEOUT)).resolves.toBe(
            false,
        );
    });

    it('restarts the grace period when Home Assistant starts running', async function () {
        const result = websocket.waitForIntegration(TIMEOUT);
        vi.advanceTimersByTime(TIMEOUT - 100);
        await running();
        vi.advanceTimersByTime(TIMEOUT - 100);
        loaded();

        await expect(result).resolves.toBe(true);
    });

    it('resolves false when the connection closes', async function () {
        await running();
        const result = websocket.waitForIntegration(TIMEOUT);

        websocket.resetClient();

        await expect(result).resolves.toBe(false);
    });

    it('waits again after a reconnect', async function () {
        await running();
        vi.advanceTimersByTime(TIMEOUT);
        websocket.resetClient();
        websocket.onClientOpen();
        await running();
        const result = websocket.waitForIntegration(TIMEOUT);
        loaded();

        await expect(result).resolves.toBe(true);
    });
});

describe('Websocket ready events', function () {
    let eventBus: EventEmitter;
    let websocket: Websocket;
    let ready: ReturnType<typeof vi.fn>;
    let initialReady: ReturnType<typeof vi.fn>;

    function emitHaReady() {
        eventBus.emit(ClientEvent.ServicesLoaded);
        eventBus.emit(ClientEvent.Running);
    }

    async function flushEvents() {
        await Promise.resolve();
        await Promise.resolve();
    }

    beforeEach(function () {
        eventBus = new EventEmitter();
        websocket = new Websocket({} as WebsocketConfig, eventBus);
        ready = vi.fn();
        initialReady = vi.fn();
        eventBus.on(ClientEvent.Ready, ready);
        eventBus.on(ClientEvent.InitialConnectionReady, initialReady);
    });

    it('emits Ready once when a connection closes before ready and reconnects', async function () {
        websocket.onClientOpen();
        websocket.resetClient();
        websocket.onClientOpen();

        emitHaReady();
        await flushEvents();

        expect(ready).toHaveBeenCalledOnce();
        expect(initialReady).toHaveBeenCalledOnce();
    });

    it('drops Ready listeners for a connection that closes before ready', async function () {
        websocket.onClientOpen();
        websocket.resetClient();

        emitHaReady();
        await flushEvents();

        expect(ready).not.toHaveBeenCalled();
    });

    it('drops Ready when the connection closes before the ready promise settles', async function () {
        websocket.onClientOpen();
        emitHaReady();
        websocket.resetClient();

        await flushEvents();

        expect(ready).not.toHaveBeenCalled();
    });

    it('emits Ready once when onClientOpen is called twice before ready', async function () {
        websocket.onClientOpen();
        websocket.onClientOpen();

        emitHaReady();
        await flushEvents();

        expect(ready).toHaveBeenCalledOnce();
    });
});

describe('Websocket ignored messages', function () {
    let eventBus: EventEmitter;
    let websocket: Websocket;

    beforeEach(function () {
        eventBus = new EventEmitter();
        websocket = new Websocket({} as WebsocketConfig, eventBus);
    });

    it('keeps the last services when an empty update arrives', function () {
        const onServices = vi.fn();
        const services = { light: {} };
        websocket.onClientServices(services);
        eventBus.on('services_updated', onServices);

        websocket.onClientServices({});

        expect(websocket.getServices()).toEqual(services);
        expect(onServices).not.toHaveBeenCalled();
    });

    it('passes on a removed entity and forgets its state', () => {
        const onAll = vi.fn();
        const onEntity = vi.fn();
        eventBus.on('ha_events:all', onAll);
        eventBus.on('ha_events:state_changed:sensor.a', onEntity);
        const states = {
            'sensor.a': entity('sensor.a', 'on'),
        } as unknown as HassEntityStates;
        websocket.states = states;

        websocket.onClientEvents({
            event_type: 'state_changed',
            data: { entity_id: 'sensor.a', new_state: null },
        } as unknown as HassEvent);

        expect(onAll).toHaveBeenCalledOnce();
        expect(onEntity).toHaveBeenCalledOnce();
        expect(websocket.getState('sensor.a')).toBeUndefined();
        expect(websocket.getStates()).toEqual({});
        // A map handed out earlier is left alone
        expect(states['sensor.a']).toBeDefined();
    });

    it.each([
        { name: 'an event without data', event: { event_type: 'my_event' } },
        {
            name: 'a state_changed event without new_state',
            event: {
                event_type: 'state_changed',
                data: { entity_id: 'sensor.a' },
            },
        },
    ])('drops $name', function ({ event }) {
        const onAll = vi.fn();
        eventBus.on('ha_events:all', onAll);
        const state = entity('sensor.a', 'on');
        websocket.states = {
            'sensor.a': state,
        } as unknown as HassEntityStates;

        websocket.onClientEvents(event as unknown as HassEvent);

        expect(onAll).not.toHaveBeenCalled();
        expect(websocket.getState('sensor.a')).toBe(state);
    });
});

describe('Websocket integration unloading', function () {
    it('forgets the integration version', function () {
        const eventBus = new EventEmitter();
        const websocket = new Websocket({} as WebsocketConfig, eventBus);
        websocket.createIntegrationEvent('loaded', '5.1.0');
        const onIntegration = vi.fn();
        eventBus.on('integration', onIntegration);

        websocket.createIntegrationEvent('unloaded');

        expect(websocket.integrationVersion).toBe(NO_VERSION);
        expect(onIntegration).toHaveBeenCalledExactlyOnceWith('unloaded');
    });
});

describe('Websocket tag list', function () {
    const tags = [{ id: 'abc', name: 'Front door' }];
    let websocket: Websocket;
    let sendMessagePromise: ReturnType<typeof vi.fn>;

    beforeEach(function () {
        websocket = new Websocket({} as WebsocketConfig, new EventEmitter());
        websocket.connectionState = ClientState.Connected;
        sendMessagePromise = vi.fn().mockResolvedValue(tags);
        websocket.client = { sendMessagePromise } as unknown as Connection;
    });

    it('fetches the tags and finds them by id', async function () {
        await expect(websocket.updateTagList()).resolves.toEqual(tags);

        expect(sendMessagePromise).toHaveBeenCalledExactlyOnceWith({
            type: 'tag/list',
        });
        expect(websocket.getTag('abc')).toEqual(tags[0]);
    });

    it('returns no tags when the first fetch fails', async function () {
        sendMessagePromise.mockRejectedValue(new Error('unknown command'));

        await expect(websocket.updateTagList()).resolves.toEqual([]);
        expect(websocket.getTag('abc')).toBeUndefined();
    });

    it('keeps the last tags when a later fetch fails', async function () {
        await websocket.updateTagList();
        sendMessagePromise.mockRejectedValue(new Error('timeout'));

        await expect(websocket.updateTagList()).resolves.toEqual(tags);
    });
});

describe('Websocket device automation', function () {
    const methods = [
        'getDeviceActions',
        'getDeviceActionCapabilities',
        'getDeviceTriggers',
        'getDeviceTriggerCapabilities',
    ] as const;
    let websocket: Websocket;
    let sendMessagePromise: ReturnType<typeof vi.fn>;

    beforeEach(function () {
        websocket = new Websocket({} as WebsocketConfig, new EventEmitter());
        websocket.connectionState = ClientState.Connected;
        sendMessagePromise = vi.fn();
        websocket.client = { sendMessagePromise } as unknown as Connection;
    });

    it.each(methods)(
        '%s returns nothing without an argument',
        async function (method) {
            await expect(
                websocket[method](undefined as never),
            ).resolves.toEqual([]);
            expect(sendMessagePromise).not.toHaveBeenCalled();
        },
    );

    it.each(methods)(
        '%s returns nothing when disconnected',
        async function (method) {
            websocket.connectionState = ClientState.Disconnected;

            await expect(websocket[method]('abc' as never)).resolves.toEqual(
                [],
            );
            expect(sendMessagePromise).not.toHaveBeenCalled();
        },
    );

    it.each(methods)(
        '%s rejects with the error from Home Assistant',
        async function (method) {
            const error = { code: 'not_found', message: 'Unknown device' };
            sendMessagePromise.mockRejectedValue(error);

            await expect(websocket[method]('abc' as never)).rejects.toBe(error);
        },
    );
});

describe('Websocket without a connection', function () {
    let websocket: Websocket;

    beforeEach(function () {
        websocket = new Websocket({} as WebsocketConfig, new EventEmitter());
    });

    it('has no floors, labels or tags', function () {
        expect(websocket.getFloors()).toEqual([]);
        expect(websocket.getLabels()).toEqual([]);
        expect(websocket.getTag('abc')).toBeUndefined();
    });

    it('returns the floors and labels it holds', function () {
        const floors = [{ floor_id: 'ground' }] as Websocket['floors'];
        const labels = [{ label_id: 'critical' }] as Websocket['labels'];
        websocket.floors = floors;
        websocket.labels = labels;

        expect(websocket.getFloors()).toBe(floors);
        expect(websocket.getLabels()).toBe(labels);
    });

    it('refuses to send', function () {
        expect(() => websocket.send({ type: 'test' })).toThrow(
            'Client is not connected',
        );
    });
});
