import Debug from 'debug';
import { EventEmitter } from 'events';
import {
    Connection,
    createConnection,
    EntityStatesChange,
    ERR_CANNOT_CONNECT,
    ERR_CONNECTION_LOST,
    ERR_HASS_HOST_REQUIRED,
    ERR_INVALID_AUTH,
    ERR_INVALID_HTTPS_TO_HTTP,
    getEntityStatesStore,
    getUser,
    HassConfig,
    HassEntityState,
    HassEntityStates,
    HassEvent,
    HassServices,
    HassServiceTarget,
    HassUser,
    HaWebSocket,
    MessageBase,
    subscribeConfig,
    subscribeServices,
} from 'home-assistant-js-websocket';

import InputError from '../common/errors/InputError';
import {
    COMPANION_MIN_VERSION,
    HA_EVENT_INTEGRATION,
    HA_EVENT_SERVICES_UPDATED,
    HA_EVENTS,
    HA_MIN_VERSION,
    INTEGRATION_EVENT,
    INTEGRATION_LOADED,
    INTEGRATION_NOT_LOADED,
    INTEGRATION_STARTUP_TIMEOUT_MS,
    INTEGRATION_UNLOADED,
    NO_VERSION,
} from '../const';
import { RED } from '../globals';
import { isCompanionTooOld } from '../helpers/companionVersion';
import {
    DeepReadonly,
    HassArea,
    HassAreas,
    HassDevice,
    HassDeviceActions,
    HassDeviceCapabilities,
    HassDevices,
    HassDeviceTriggers,
    HassEntityRegistry,
    HassEntityRegistryEntry,
    HassFloor,
    HassLabel,
    HassTag,
    HassTags,
    SubscriptionUnsubscribe,
} from '../types/home-assistant';
import packageVersion from '../version';
import { Credentials, HaEvent } from './';
import {
    subscribeAreaRegistry,
    subscribeDeviceRegistry,
    subscribeEntityRegistry,
    subscribeFloorRegistry,
    subscribeLabelRegistry,
} from './collections';
import createSocket, { atLeastHaVersion } from './createSocket';
import { startHeartbeat, StopHeartbeat } from './heartbeat';

const debug = Debug('home-assistant:ws');

export type WebsocketConfig = Credentials & {
    rejectUnauthorizedCerts: boolean;
    connectionDelay: boolean;
    heartbeatInterval: number;
};

type HassDeviceCapabilitiesResponse = {
    extra_fields: HassDeviceCapabilities;
};

export enum ClientState {
    Connecting = 0,
    Connected = 1,
    Disconnected = 2,
    Error = 3,
    Running = 4,
}

export enum ClientEvent {
    Close = 'ha_client:close',
    Connected = 'ha_client:connected',
    Connecting = 'ha_client:connecting',
    Error = 'ha_client:error',
    InitialConnectionReady = 'initial_connection_ready',
    Integration = 'integration',
    Open = 'ha_client:open',
    Ready = 'ha_client:ready',
    RegistriesLoaded = 'ha_client:registries_loaded',
    Running = 'ha_client:running',
    ServicesLoaded = 'ha_client:services_loaded',
    StatesLoaded = 'ha_client:states_loaded',
    StatesUpdated = 'ha_client:states_updated',
}

// The reply to nodered/info, which may gain other keys
interface IntegrationInfo {
    version: string;
    features?: string[];
}

interface IntegrationWaiter {
    settle: (loaded: boolean) => void;
    arm: () => void;
}

const registryIndexes = new WeakMap<object, Map<unknown, unknown>>();

/**
 * The entry of a registry list with an ID. The list is indexed on first use; a
 * registry update brings a new list, so the index follows it.
 */
function findById<T, K extends keyof T>(
    registry: T[],
    key: K,
    id: T[K],
): T | undefined {
    let index = registryIndexes.get(registry) as Map<T[K], T> | undefined;
    if (!index) {
        index = new Map(registry.map((entry) => [entry[key], entry]));
        registryIndexes.set(registry, index);
    }

    return index.get(id);
}

export default class Websocket {
    readonly #config: WebsocketConfig;
    readonly #eventBus: EventEmitter;
    #servicesLoaded = false;
    #statesLoaded = false;
    #stopHeartbeat?: StopHeartbeat;
    #subscribedEvents = new Set<string>();
    #unsubCallback: { [id: string]: () => void } = {};
    #nextEvents?: { [nodeId: string]: string };
    #eventsUpdate?: Promise<void>;
    #integrationWaiters = new Set<IntegrationWaiter>();
    #pendingReadyCleanups = new Map<ClientEvent, () => void>();
    #homeAssistantRunningAt?: number;
    #isAreaRegistryLoaded = false;
    #isDeviceRegistryLoaded = false;
    #isEntityRegistryLoaded = false;
    #isFloorRegistryLoaded = false;
    #isLabelRegistryLoaded = false;
    #isAllRegistriesLoaded = false;
    #states: HassEntityStates = {};
    #stateUpdates = new Map<string, HassEntityState>();
    // Preserve the last known states when the library store becomes empty.
    #entityStateCache?: Map<string, HassEntityState>;
    #entityStateSnapshot?: HassEntityStates;
    #rebuildCacheOnNextUpdate = false;

    areas: HassAreas = [];
    client!: Connection;
    devices: HassDevices = [];
    entities: HassEntityRegistry = new Map();
    floors: HassFloor[] = [];
    labels: HassLabel[] = [];
    connectionState = ClientState.Disconnected;
    integrationVersion = NO_VERSION;
    // What the integration says it supports
    integrationFeatures: readonly string[] = [];
    isHomeAssistantRunning = false;
    services: HassServices = {};
    tags: HassTags | null = null;

    constructor(config: WebsocketConfig, eventBus: EventEmitter) {
        this.#config = config;
        this.#eventBus = eventBus;

        this.#eventBus.on(
            ClientEvent.Connecting,
            this.onClientConnecting.bind(this),
        );
        this.onStatesLoadedAndRunning(ClientEvent.InitialConnectionReady);
    }

    get isConnected(): boolean {
        return this.connectionState === ClientState.Connected;
    }

    get isStatesLoaded(): boolean {
        return this.#statesLoaded;
    }

    // Reading the full map materializes pending updates; avoid this on the event path.
    get states(): HassEntityStates {
        if (this.#entityStateCache) {
            if (!this.#entityStateSnapshot) {
                const snapshot: HassEntityStates = {};
                for (const [entityId, state] of this.#entityStateCache) {
                    snapshot[entityId] = state;
                }
                for (const [entityId, state] of this.#stateUpdates) {
                    snapshot[entityId] = state;
                }
                this.#entityStateSnapshot = snapshot;
            }
            return this.#entityStateSnapshot;
        }
        if (this.#stateUpdates.size > 0) {
            const snapshot = { ...this.#states };
            for (const [entityId, state] of this.#stateUpdates) {
                snapshot[entityId] = state;
            }
            this.#states = snapshot;
            this.#stateUpdates.clear();
        }
        return this.#states;
    }

    set states(states: HassEntityStates) {
        this.#entityStateCache = undefined;
        this.#entityStateSnapshot = undefined;
        this.#rebuildCacheOnNextUpdate = false;
        this.#states = states;
        this.#stateUpdates.clear();
    }

    #removeState(entityId: string) {
        this.#stateUpdates.delete(entityId);
        if (this.#entityStateCache) {
            this.#entityStateCache.delete(entityId);
        } else if (entityId in this.#states) {
            // Previously returned maps may be shared
            const states = { ...this.#states };
            delete states[entityId];
            this.#states = states;
        }
    }

    #emitEvent(event: string, data?: DeepReadonly<object | string>) {
        return this.#eventBus.emit(event, data);
    }

    async connect(): Promise<void> {
        // Convert from http:// -> ws://, https:// -> wss://
        const url = `ws${this.#config.host.substring(4)}/api/websocket`;

        const auth = {
            type: 'auth',
            access_token: this.#config.access_token,
        };

        this.client = await createConnection({
            createSocket: () =>
                createSocket({
                    auth,
                    connectionDelay: this.#config.connectionDelay,
                    eventBus: this.#eventBus,
                    rejectUnauthorizedCerts:
                        this.#config.rejectUnauthorizedCerts,
                    url,
                }) as unknown as Promise<HaWebSocket>,
        }).catch((e) => {
            this.connectionState = ClientState.Error;
            this.#emitEvent(ClientEvent.Error);

            // Handle connection errors
            let message: string | undefined;
            switch (e) {
                case ERR_CANNOT_CONNECT:
                    message = RED._('home-assistant.error.cannot_connect');
                    break;
                case ERR_INVALID_AUTH:
                    message = RED._('home-assistant.error.invalid_auth');
                    break;
                case ERR_CONNECTION_LOST:
                    message = RED._('home-assistant.error.connection_lost');
                    break;
                case ERR_HASS_HOST_REQUIRED:
                    message = RED._('home-assistant.error.hass_host_required');
                    break;
                case ERR_INVALID_HTTPS_TO_HTTP:
                    message = 'ERR_INVALID_HTTPS_TO_HTTP';
                    break;
            }

            throw message ? new Error(message) : e;
        });

        // Check if user has admin privileges
        await this.#checkUserType();
        // Check if Home Assistant version is supported
        this.#checkHomeAssistantVersion();

        this.onClientOpen();
        // emit connected for only the first connection to the server
        // so we can setup certain things only once like registerEvents
        this.#emitEvent(ClientEvent.Connected);
        this.#clientEvents();
        this.#haEvents();
    }

    #checkHomeAssistantVersion() {
        const [major, minor, patch] = HA_MIN_VERSION.split('.').map(Number);
        if (!atLeastHaVersion(this.client.haVersion, major, minor, patch)) {
            this.connectionState = ClientState.Error;
            this.client.close();
            throw new Error(
                RED._('home-assistant.error.ha_version_not_supported', {
                    version: this.client.haVersion,
                    min_version: HA_MIN_VERSION,
                }),
            );
        }
    }

    async #checkUserType() {
        const user = await this.getUser();
        if (user.is_admin === false) {
            this.connectionState = ClientState.Error;
            this.client.close();
            throw new Error(RED._('home-assistant.error.user_not_admin'));
        }
    }

    getUser(): Promise<HassUser> {
        return getUser(this.client);
    }

    #clientEvents() {
        // Client events
        this.client.addEventListener('ready', this.onClientOpen.bind(this));
        this.client.addEventListener(
            'disconnected',
            this.onClientClose.bind(this),
        );
        this.client.addEventListener(
            'reconnect-error',
            this.onClientError.bind(this),
        );
    }

    async #haEvents() {
        // Home Assistant Events
        await this.client.subscribeEvents<HassEvent>(
            (evt) => this.#integrationEvent(evt),
            HA_EVENT_INTEGRATION,
        );
        subscribeConfig(this.client, (config) =>
            this.onClientConfigUpdate(config),
        );
        getEntityStatesStore(this.client, { batchUpdates: false }).subscribe(
            this.onEntityStates.bind(this),
        );
        subscribeServices(this.client, this.onClientServices.bind(this));

        subscribeAreaRegistry(this.client, (areas) => {
            this.#isAreaRegistryLoaded = true;
            this.areas = areas;
            this.#checkIfAllRegistriesLoaded();
            this.#emitEvent(HaEvent.AreaRegistryUpdated, areas);
        });
        subscribeDeviceRegistry(this.client, (devices) => {
            this.#isDeviceRegistryLoaded = true;
            this.devices = devices;
            this.#checkIfAllRegistriesLoaded();
            this.#emitEvent(HaEvent.DeviceRegistryUpdated, devices);
        });
        subscribeEntityRegistry(
            this.client,
            this.onClientEntityRegistry.bind(this),
        );
        subscribeFloorRegistry(this.client, (floors) => {
            this.#isFloorRegistryLoaded = true;
            this.floors = floors;
            this.#checkIfAllRegistriesLoaded();
            this.#emitEvent(HaEvent.FloorRegistryUpdated, floors);
        });
        subscribeLabelRegistry(this.client, (labels) => {
            this.#isLabelRegistryLoaded = true;
            this.labels = labels;
            this.#checkIfAllRegistriesLoaded();
            this.#emitEvent(HaEvent.LabelRegistryUpdated, labels);
        });
    }

    #checkIfAllRegistriesLoaded() {
        if (
            !this.#isAllRegistriesLoaded &&
            this.#isAreaRegistryLoaded &&
            this.#isDeviceRegistryLoaded &&
            this.#isEntityRegistryLoaded &&
            this.#isFloorRegistryLoaded &&
            this.#isLabelRegistryLoaded &&
            this.isStatesLoaded &&
            this.#servicesLoaded &&
            this.isHomeAssistantRunning
        ) {
            this.#emitEvent(ClientEvent.RegistriesLoaded);
            this.#isAllRegistriesLoaded = true;
        }
    }

    get isAllRegistriesLoaded(): boolean {
        return this.#isAllRegistriesLoaded;
    }

    #onHomeAssistantRunning() {
        if (!this.isHomeAssistantRunning) {
            this.isHomeAssistantRunning = true;
            this.#homeAssistantRunningAt = Date.now();
            // The grace period starts now
            this.#integrationWaiters.forEach((waiter) => waiter.arm());
            this.#emitEvent(ClientEvent.Running);
            if (this.integrationVersion === NO_VERSION) {
                this.createIntegrationEvent(INTEGRATION_NOT_LOADED);
            }
            this.#checkIfAllRegistriesLoaded();
        }
    }

    #integrationEvent(evt: Partial<HassEvent>) {
        const oldVersion = this.integrationVersion;
        switch (evt?.data?.type) {
            case INTEGRATION_LOADED:
                this.integrationVersion = evt.data.version;
                this.integrationFeatures = evt.data.features ?? [];
                break;
            case INTEGRATION_UNLOADED:
                this.#forgetIntegration();
                break;
            case INTEGRATION_NOT_LOADED:
                this.#emitEvent(INTEGRATION_EVENT, evt.data.type);
                return;
        }
        if (oldVersion !== this.integrationVersion) {
            this.#emitEvent(INTEGRATION_EVENT, evt?.data?.type);
        }
        if (this.integrationVersion !== NO_VERSION) {
            this.#settleIntegrationWaiters(true);
        }
    }

    #forgetIntegration() {
        this.integrationVersion = NO_VERSION;
        this.integrationFeatures = [];
    }

    /**
     * Resolve true once the companion integration is loaded. While Home
     * Assistant is starting, the integration can load after states_loaded and
     * running, so wait for it until a grace period after running ends.
     * Resolve false when the connection drops or the grace period is over.
     */
    waitForIntegration(
        timeout = INTEGRATION_STARTUP_TIMEOUT_MS,
    ): Promise<boolean> {
        if (this.integrationVersion !== NO_VERSION) {
            return Promise.resolve(true);
        }
        if (!this.isConnected) {
            return Promise.resolve(false);
        }
        // Before running, wait up to the timeout from now; the deadline is
        // reset when running arrives
        const startedAt = Date.now();
        const deadline = () =>
            this.isHomeAssistantRunning &&
            this.#homeAssistantRunningAt !== undefined
                ? this.#homeAssistantRunningAt + timeout
                : startedAt + timeout;
        if (deadline() <= startedAt) {
            return Promise.resolve(false);
        }

        return new Promise((resolve) => {
            let timer: ReturnType<typeof setTimeout> | undefined;
            const waiter: IntegrationWaiter = {
                settle: (loaded) => {
                    clearTimeout(timer);
                    this.#integrationWaiters.delete(waiter);
                    resolve(loaded);
                },
                arm: () => {
                    clearTimeout(timer);
                    timer = setTimeout(
                        () => waiter.settle(false),
                        Math.max(0, deadline() - Date.now()),
                    );
                },
            };
            this.#integrationWaiters.add(waiter);
            waiter.arm();
        });
    }

    #settleIntegrationWaiters(loaded: boolean) {
        [...this.#integrationWaiters].forEach((waiter) =>
            waiter.settle(loaded),
        );
    }

    // Nodes call this unawaited as they start or are removed, so calls can
    // overlap. Run one update at a time, each with the latest events list,
    // so a change never acts on subscriptions another one is still making.
    subscribeEvents(events: { [nodeId: string]: string }): Promise<void> {
        this.#nextEvents = events;
        this.#eventsUpdate ??= this.#runEventsUpdates().finally(() => {
            this.#eventsUpdate = undefined;
        });
        return this.#eventsUpdate;
    }

    async #runEventsUpdates(): Promise<void> {
        while (this.#nextEvents) {
            const events = this.#nextEvents;
            this.#nextEvents = undefined;
            await this.#updateEventSubscriptions(events);
        }
    }

    async #updateEventSubscriptions(events: {
        [nodeId: string]: string;
    }): Promise<void> {
        const currentEvents = new Set(Object.values(events));

        // If events contains '__ALL__' register all events and skip individual ones
        if (currentEvents.has('__ALL__')) {
            if (this.#subscribedEvents.has('__ALL__')) {
                // Nothing to do
                return;
            }

            this.#subscribedEvents.forEach((e) => {
                if (e !== '__ALL__') {
                    this.#unsubCallback[e]();
                    delete this.#unsubCallback[e];
                    this.#subscribedEvents.delete(e);
                }
            });

            // subscribe to all event and save unsubscribe callback
            this.#unsubCallback.__ALL__ =
                await this.client.subscribeEvents<HassEvent>((ent) =>
                    this.onClientEvents(ent),
                );

            this.#subscribedEvents.add('__ALL__');
            return;
        }

        // Always need the state_changed event
        currentEvents.add(HaEvent.StateChanged);
        currentEvents.add(HaEvent.TagScanned);

        const add = new Set(
            [...currentEvents].filter((x) => !this.#subscribedEvents.has(x)),
        );
        const remove = new Set(
            [...this.#subscribedEvents].filter((x) => !currentEvents.has(x)),
        );

        // Create new subscription list
        this.#subscribedEvents = new Set([
            ...[...currentEvents].filter((x) => this.#subscribedEvents.has(x)),
            ...add,
        ]);

        // Remove unused subscriptions
        remove.forEach((e) => {
            this.#unsubCallback[e]();
            delete this.#unsubCallback[e];
        });

        // Subscribe to each event type and save each unsubscribe callback
        for (const type of add) {
            this.#unsubCallback[type] =
                await this.client.subscribeEvents<HassEvent>(
                    (ent) => this.onClientEvents(ent),
                    type,
                );
        }
    }

    subscribeMessage<Result>(
        callback: (result: Result) => void,
        subscribeMessage: MessageBase,
        options: { resubscribe?: boolean },
    ): Promise<SubscriptionUnsubscribe> {
        this.#assertCompanionSupports(subscribeMessage);
        return this.client.subscribeMessage(
            callback,
            subscribeMessage,
            options,
        );
    }

    onEntityStates(
        states: ReadonlyMap<string, HassEntityState>,
        change: EntityStatesChange,
    ): void {
        // Ignore empty maps, including those received after reconnecting.
        if (!states.size) {
            this.#rebuildCacheOnNextUpdate = true;
            return;
        }
        if (
            change.replace ||
            !this.#entityStateCache ||
            this.#rebuildCacheOnNextUpdate
        ) {
            this.#entityStateCache = new Map(states);
        } else {
            for (const id of change.changed.keys()) {
                const state = states.get(id);
                if (state) {
                    this.#entityStateCache.set(id, state);
                } else {
                    this.#entityStateCache.delete(id);
                }
            }
        }
        this.#rebuildCacheOnNextUpdate = false;
        this.#stateUpdates.clear();
        this.#entityStateSnapshot = undefined;
        // Global context and other listeners still receive full snapshots.
        if (this.#eventBus.listenerCount(ClientEvent.StatesUpdated)) {
            this.#emitEvent(ClientEvent.StatesUpdated, this.states);
        }
        if (!this.#statesLoaded) {
            this.#statesLoaded = true;
            this.#emitEvent(ClientEvent.StatesLoaded, this.states);
            this.#checkIfAllRegistriesLoaded();
        }
    }

    onClientEntityRegistry(entities: HassEntityRegistryEntry[]): void {
        this.#isEntityRegistryLoaded = true;
        this.entities = new Map(
            entities.map((entity) => [entity.entity_id, entity]),
        );
        this.#checkIfAllRegistriesLoaded();
        this.#emitEvent(HaEvent.EntityRegistryUpdated, entities);
    }

    onClientServices(services: HassServices): void {
        if (!services || Object.keys(services).length === 0) {
            return;
        }

        this.services = services;
        this.#emitEvent(HA_EVENT_SERVICES_UPDATED, this.services);
        if (!this.#servicesLoaded) {
            this.#servicesLoaded = true;
            this.#emitEvent(ClientEvent.ServicesLoaded);
            this.#checkIfAllRegistriesLoaded();
        }
    }

    onStatesLoadedAndRunning(event: ClientEvent = ClientEvent.Ready): void {
        this.#pendingReadyCleanups.get(event)?.();

        const pendingListeners = new Set<() => void>();
        const waitFor = (eventName: ClientEvent): Promise<unknown> =>
            new Promise((resolve) => {
                const cleanup = () => {
                    this.#eventBus.removeListener(eventName, listener);
                    pendingListeners.delete(cleanup);
                };
                const listener = (value: unknown) => {
                    cleanup();
                    resolve(value);
                };
                pendingListeners.add(cleanup);
                this.#eventBus.once(eventName, listener);
            });

        const cancel = () => {
            for (const cleanup of [...pendingListeners]) {
                cleanup();
            }
            if (this.#pendingReadyCleanups.get(event) === cancel) {
                this.#pendingReadyCleanups.delete(event);
            }
        };
        this.#pendingReadyCleanups.set(event, cancel);

        const statesLoaded = waitFor(ClientEvent.ServicesLoaded);
        const homeAssinstantRunning = waitFor(ClientEvent.Running);
        Promise.all([statesLoaded, homeAssinstantRunning]).then(([states]) => {
            if (this.#pendingReadyCleanups.get(event) !== cancel) {
                return;
            }
            this.#pendingReadyCleanups.delete(event);
            this.#eventBus.emit(event, states);
        });
    }

    onClientEvents(hassEvent: HassEvent): void {
        if (!hassEvent || !hassEvent.data) {
            return;
        }

        const eventType = hassEvent.event_type;
        const entityId = hassEvent?.data?.entity_id;
        const event = {
            event_type: eventType,
            entity_id: entityId,
            event: hassEvent.data,
            origin: hassEvent.origin,
            time_fired: hassEvent.time_fired,
            context: hassEvent.context,
        };

        if (eventType === HaEvent.StateChanged) {
            const state = event?.event?.new_state;
            // Validate a minimum state_changed event. A null state is a
            // removed entity
            if (state !== undefined && entityId) {
                // Subscription maps and previously returned snapshots may be shared.
                if (state) {
                    this.#stateUpdates.set(entityId, state);
                } else {
                    this.#removeState(entityId);
                }
                this.#entityStateSnapshot = undefined;
            } else {
                debug(
                    `Not processing ${HaEvent.StateChanged} event: ${JSON.stringify(
                        event,
                    )}`,
                );
                return;
            }
        }

        // Emit on the event type channel
        if (eventType) {
            this.#emitEvent(`${HA_EVENTS}:${eventType}`, event);

            // Most specific emit for event_type and entity_id
            if (entityId) {
                this.#emitEvent(`${HA_EVENTS}:${eventType}:${entityId}`, event);
            }
        }

        // Emit on all channel
        this.#emitEvent(`${HA_EVENTS}:all`, event);
    }

    async onClientConfigUpdate(config: HassConfig): Promise<void> {
        if (
            config.components.includes('nodered') &&
            this.integrationVersion === NO_VERSION
        ) {
            try {
                const { version, features } = await this.getIntegrationInfo();
                // A loaded event that arrived meanwhile says more than the
                // reply, which has no features from an older command
                if (this.integrationVersion === NO_VERSION) {
                    this.createIntegrationEvent(
                        INTEGRATION_LOADED,
                        version,
                        features,
                    );
                }
            } catch (e) {}
        }

        if (!this.tags && config.components.includes('tag')) {
            await this.updateTagList();
        }

        if (config.state === 'RUNNING') {
            this.#onHomeAssistantRunning();
        }
    }

    async updateTagList(): Promise<HassTags> {
        try {
            this.tags = await this.send<HassTags>({
                type: 'tag/list',
            });
        } catch (e) {
            debug(`Error fetching tag list: ${e}`);
        }

        return this.tags ?? [];
    }

    async getIntegrationInfo(): Promise<IntegrationInfo> {
        try {
            return await this.send<IntegrationInfo>({
                type: 'nodered/info',
                contrib_version: packageVersion,
                features: [],
            });
        } catch (e) {
            if ((e as { code?: string }).code !== 'unknown_command') throw e;
        }

        // An integration without nodered/info lists no features
        return { version: await this.#getIntegrationVersion() };
    }

    async #getIntegrationVersion(): Promise<string> {
        // Probe without contrib_version first: old companions reject unknown keys.
        const version = await this.send<string>({
            type: 'nodered/version',
        });
        try {
            await this.send<string>({
                type: 'nodered/version',
                contrib_version: packageVersion,
            });
        } catch (e) {
            debug(`Error announcing contrib version: ${e}`);
        }
        return version;
    }

    createIntegrationEvent(
        type: string,
        version?: string,
        features?: string[],
    ): void {
        this.#integrationEvent({
            data: { type, version, features },
        });
    }

    onClientOpen(): void {
        this.onStatesLoadedAndRunning();
        this.#forgetIntegration();
        this.isHomeAssistantRunning = false;
        this.#homeAssistantRunningAt = undefined;
        this.connectionState = ClientState.Connected;
        if (this.#config.heartbeatInterval) {
            this.#stopAssignedHeartbeat();
            this.#stopHeartbeat = startHeartbeat(
                this.client,
                this.#config.heartbeatInterval,
                this.#config.host,
            );
        }
        this.#emitEvent(ClientEvent.Open);
    }

    onClientClose(): void {
        debug('events connection closed, cleaning up connection');
        this.resetClient();
    }

    onClientError(data: DeepReadonly<object | string>): void {
        debug('events connection error, cleaning up connection');
        debug(data);
        this.#emitEvent(ClientEvent.Error, data);
        this.resetClient();
    }

    onClientConnecting(): void {
        this.connectionState = ClientState.Connecting;
    }

    close(): void {
        this.#stopAssignedHeartbeat();
        this?.client?.close();
    }

    #stopAssignedHeartbeat(): void {
        if (typeof this.#stopHeartbeat === 'function') {
            const stopHeartbeat = this.#stopHeartbeat;
            this.#stopHeartbeat = undefined;
            stopHeartbeat();
        }
    }

    resetClient(): void {
        this.#stopAssignedHeartbeat();
        this.#forgetIntegration();
        this.isHomeAssistantRunning = false;
        this.#servicesLoaded = false;
        this.#statesLoaded = false;
        this.#isAreaRegistryLoaded = false;
        this.#isDeviceRegistryLoaded = false;
        this.#isEntityRegistryLoaded = false;
        this.#isFloorRegistryLoaded = false;
        this.#isLabelRegistryLoaded = false;
        this.#homeAssistantRunningAt = undefined;
        this.connectionState = ClientState.Disconnected;
        this.#settleIntegrationWaiters(false);
        // Drop Ready listeners from a connection that closed before it became
        // ready. Keep the one-time InitialConnectionReady waiter so nodes can
        // still initialize on the first connection that does become ready.
        this.#pendingReadyCleanups.get(ClientEvent.Ready)?.();
        this.#emitEvent(ClientEvent.Close);
    }

    getAreas(): DeepReadonly<HassAreas> {
        return this.areas;
    }

    getArea(areaId: string): DeepReadonly<HassArea> | undefined {
        return findById(this.areas, 'area_id', areaId);
    }

    getDevices(): DeepReadonly<HassDevices> {
        return this.devices;
    }

    getDevice(deviceId: string): DeepReadonly<HassDevice> | undefined {
        return findById(this.devices, 'id', deviceId);
    }

    async getDeviceActions(deviceId?: string): Promise<HassDeviceActions> {
        if (!this.isConnected || !deviceId) return [];

        const results = await this.send<HassDeviceActions>({
            type: 'device_automation/action/list',
            device_id: deviceId,
        });

        return results;
    }

    async getDeviceActionCapabilities(action: {
        [key: string]: any;
    }): Promise<HassDeviceCapabilities> {
        if (!this.isConnected || !action) return [];

        const results = await this.send<HassDeviceCapabilitiesResponse>({
            type: 'device_automation/action/capabilities',
            action,
        });

        return results.extra_fields;
    }

    async getDeviceTriggers(deviceId?: string): Promise<HassDeviceTriggers> {
        if (!this.isConnected || !deviceId) return [];

        const results = await this.send<HassDeviceTriggers>({
            type: 'device_automation/trigger/list',
            device_id: deviceId,
        });

        return results;
    }

    async getDeviceTriggerCapabilities(trigger: {
        [key: string]: any;
    }): Promise<HassDeviceCapabilities> {
        if (!this.isConnected || !trigger) return [];

        const results = await this.send<HassDeviceCapabilitiesResponse>({
            type: 'device_automation/trigger/capabilities',
            trigger,
        });

        return results.extra_fields;
    }

    getEntities(): DeepReadonly<HassEntityRegistry> {
        return this.entities;
    }

    getEntity(
        entityId: string,
    ): DeepReadonly<HassEntityRegistryEntry> | undefined {
        return this.entities.get(entityId);
    }

    getFloors(): DeepReadonly<HassFloor[]> {
        return this.floors;
    }

    getFloor(floorId: string): DeepReadonly<HassFloor> | undefined {
        return findById(this.floors, 'floor_id', floorId);
    }

    getLabels(): DeepReadonly<HassLabel[]> {
        return this.labels;
    }

    getLabel(labelId: string): DeepReadonly<HassLabel> | undefined {
        return findById(this.labels, 'label_id', labelId);
    }

    getStates(): DeepReadonly<HassEntityStates> {
        return this.states;
    }

    getState(entityId: string): DeepReadonly<HassEntityState> | undefined {
        return (
            this.#stateUpdates.get(entityId) ??
            (this.#entityStateCache
                ? this.#entityStateCache.get(entityId)
                : this.#states[entityId])
        );
    }

    getServices(): DeepReadonly<HassServices> {
        return this.services;
    }

    getTag(tagId: string): DeepReadonly<HassTag> | undefined {
        return this.tags?.find((tag) => tag.id === tagId);
    }

    callService(
        domain: string,
        service: string,
        data?: { [key: string]: any },
        target?: HassServiceTarget,
    ): Promise<Record<string, unknown>> {
        const services = this.getServices();
        const returnResponse = !!services[domain]?.[service]?.response;

        const serviceCall = {
            type: 'call_service',
            domain,
            service,
            service_data: data,
            target,
            return_response: returnResponse,
        };

        return this.send(serviceCall);
    }

    // These messages are how the version is learned
    #assertCompanionSupports({ type }: MessageBase) {
        if (
            type.startsWith('nodered/') &&
            type !== 'nodered/version' &&
            type !== 'nodered/info' &&
            isCompanionTooOld(this.integrationVersion)
        ) {
            throw new InputError(
                [
                    'home-assistant.error.companion_version_unsupported',
                    {
                        min_version: COMPANION_MIN_VERSION,
                        version: this.integrationVersion,
                    },
                ],
                'home-assistant.status.companion_version',
            );
        }
    }

    send<Results>(data: MessageBase): Promise<Results> {
        if (!this.isConnected) {
            throw new Error(RED._('home-assistant.error.client_not_connected'));
        }
        this.#assertCompanionSupports(data);
        debug(`Send: ${JSON.stringify(data)}`);
        return this.client
            ?.sendMessagePromise<Results>(data)
            .catch((err: unknown) => {
                throw normalizeSendError(err);
            });
    }
}

// The library rejects a lost connection with the whole result message or a
// bare error code, not the { code, message } it uses for API errors
function normalizeSendError(err: unknown): unknown {
    // Queued message rejected after a failed reconnect; the library gives no message
    if (err === ERR_CONNECTION_LOST) {
        return {
            code: ERR_CONNECTION_LOST,
            message: RED._('home-assistant.error.request_connection_lost'),
        };
    }
    // In-flight message rejected on disconnect with the full
    // { type: 'result', success: false, error } message
    if (
        typeof err === 'object' &&
        err !== null &&
        'type' in err &&
        err.type === 'result' &&
        'error' in err
    ) {
        return err.error;
    }
    // API errors already arrive as { code, message }
    return err;
}
