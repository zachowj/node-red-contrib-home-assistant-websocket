import { HassEntityStates, HassServices } from 'home-assistant-js-websocket';
import { throttle } from 'lodash';

import ClientEvents from '../../common/events/ClientEvents';
import { NO_VERSION } from '../../const';
import { RED } from '../../globals';
import { HaEvent } from '../../homeAssistant';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { ClientEvent } from '../../homeAssistant/Websocket';
import {
    HassArea,
    HassDevice,
    HassEntity,
    HassEntityRegistryEntry,
    HassFloor,
    HassLabel,
    HassStateChangedEvent,
    ServerConnection,
    SlimHassDevice,
    SlimHassEntity,
    SlimHassEntityRegistryEntry,
} from '../../types/home-assistant';
import {
    deriveAllowlist,
    MAX_ARRAY_LENGTH,
    setsEqual,
} from './attributeAllowlist';

/** The entity fields the editor needs: it never gets full attributes. */
const toSlimEntity = (
    entityId: string,
    state: HassEntity | null | undefined,
    allowlist: ReadonlySet<string>,
): SlimHassEntity => {
    const attributes: Record<string, any> = {
        device_class: state?.attributes.device_class,
        friendly_name: state?.attributes.friendly_name,
        icon: state?.attributes.icon,
    };
    for (const name of allowlist) {
        const value = state?.attributes[name];
        if (value === undefined) continue;
        if (Array.isArray(value) && value.length > MAX_ARRAY_LENGTH) continue;
        attributes[name] = value;
    }
    return {
        entity_id: entityId,
        state: state?.state as string,
        attribute_names: Object.keys(state?.attributes ?? {}).sort(),
        attributes: attributes as SlimHassEntity['attributes'],
    };
};

/** A connection's payload, without the versions that aren't known. */
const toConnection = (
    state: ServerConnection['state'],
    haVersion: string,
    integrationVersion = NO_VERSION,
): ServerConnection => {
    const connection: ServerConnection = { state };
    if (haVersion !== NO_VERSION) connection.haVersion = haVersion;
    if (integrationVersion !== NO_VERSION) {
        connection.integrationVersion = integrationVersion;
    }
    return connection;
};

export default class Comms {
    /** Also for a server without a client, which has no `Comms`. */
    static publishConnection(
        serverId: string,
        connection: ServerConnection,
    ): void {
        RED.comms.publish(
            `homeassistant/connection/${serverId}`,
            connection,
            true,
        );
    }

    readonly #clientEvents: ClientEvents;
    readonly #homeAssistant: HomeAssistant;
    readonly #serverId: string;
    #allowlist: Set<string>;

    constructor(
        serverId: string,
        homeAssistant: HomeAssistant,
        clientEvents: ClientEvents,
    ) {
        this.#clientEvents = clientEvents;
        this.#homeAssistant = homeAssistant;
        this.#serverId = serverId;
        this.#allowlist = deriveAllowlist(
            homeAssistant.websocket?.getServices(),
        );

        this.startListeners();
        // Says "disconnected" for a server that never gets as far as an event
        this.onConnectionChanged();
    }

    startListeners(): void {
        this.#clientEvents.addListeners(this, [
            ['ha_events:state_changed', this.onStateChanged],
            [ClientEvent.Integration, this.onIntegrationEvent],
            [ClientEvent.Open, this.onConnectionChanged],
            [ClientEvent.Running, this.onConnectionChanged],
            [ClientEvent.Close, this.onConnectionChanged],
            [ClientEvent.StatesLoaded, this.onStatesLoaded],
            [HaEvent.AreaRegistryUpdated, this.onAreaRegistryUpdate],
            [HaEvent.DeviceRegistryUpdated, this.onDeviceRegistryUpdate],
            [HaEvent.FloorRegistryUpdated, this.onFloorRegistryUpdate],
            [HaEvent.LabelRegistryUpdated, this.onLabelRegistryUpdate],
            [HaEvent.EntityRegistryUpdated, this.onEntityRegistryUpdate],
            [HaEvent.ServicesUpdated, this.onServicesUpdated],
        ]);
    }

    publish(type: string, data: { [key: string]: any }, retain = true): void {
        RED.comms.publish(
            `homeassistant/${type}/${this.#serverId}`,
            data,
            retain,
        );
    }

    onConnectionChanged(): void {
        const { isConnected, isHomeAssistantRunning } = this.#homeAssistant;
        let state: ServerConnection['state'] = 'disconnected';
        if (isHomeAssistantRunning) state = 'connected';
        else if (isConnected) state = 'starting';

        const { version, integrationVersion } = this.#homeAssistant;
        Comms.publishConnection(
            this.#serverId,
            toConnection(state, version, integrationVersion),
        );
    }

    /**
     * The retained state outlives a server that isn't started again, such as a
     * disabled one.
     */
    onClose(): void {
        const { version } = this.#homeAssistant;
        Comms.publishConnection(
            this.#serverId,
            toConnection('disconnected', version),
        );
    }

    onAreaRegistryUpdate(areas: HassArea[]): void {
        this.publish('areas', areas);
    }

    onDeviceRegistryUpdate(devices: HassDevice[]): void {
        const slimDevices: SlimHassDevice[] = devices.map((device) => {
            return {
                area_id: device.area_id,
                id: device.id,
                labels: device.labels,
                name: device.name,
                name_by_user: device.name_by_user,
                parent_device_id: device.parent_device_id,
                via_device_id: device.via_device_id,
            };
        });

        this.publish('devices', slimDevices);
    }

    onFloorRegistryUpdate(floors: HassFloor[]): void {
        this.publish('floors', floors);
    }

    onLabelRegistryUpdate(labels: HassLabel[]): void {
        this.publish('labels', labels);
    }

    onEntityRegistryUpdate(entities: HassEntityRegistryEntry[]): void {
        const slimEntities: SlimHassEntityRegistryEntry[] = entities.map(
            (entity) => {
                return {
                    area_id: entity.area_id,
                    device_id: entity.device_id,
                    entity_id: entity.entity_id,
                    id: entity.id,
                    labels: entity.labels,
                    name: entity.name,
                    original_name: entity.original_name,
                    platform: entity.platform,
                    translation_key: entity.translation_key,
                };
            },
        );
        this.publish('entityRegistry', slimEntities);
    }

    onIntegrationEvent(eventType: string): void {
        this.publish('integration', {
            event: eventType,
            version: this.#homeAssistant.integrationVersion,
        });
        this.onConnectionChanged();
    }

    onServicesUpdated(services: HassServices): void {
        this.publish('services', services);

        const allowlist = deriveAllowlist(services);
        if (setsEqual(allowlist, this.#allowlist)) return;
        this.#allowlist = allowlist;
        const states = this.#homeAssistant.websocket?.getStates();
        if (states && Object.keys(states).length > 0) {
            this.onStatesLoaded(states as HassEntityStates);
        }
    }

    // Raw states, slimmed when published, so an allowlist change in between
    // applies to entries still waiting in the batch.
    #stateChangedBatchedUpdates: Map<string, HassEntity | null | undefined> =
        new Map();

    // The published snapshot. Node-RED retains this object, not a copy of it,
    // and sends it to each editor that subscribes later: changing it in place
    // keeps it current without sending it again.
    #snapshot: { [entity_id: string]: SlimHassEntity } = {};

    #throttledStateChangedPublish = throttle(() => {
        const changed = Array.from(
            this.#stateChangedBatchedUpdates,
            ([entityId, state]) => {
                const slim = toSlimEntity(entityId, state, this.#allowlist);
                if (state) this.#snapshot[entityId] = slim;
                else delete this.#snapshot[entityId];
                return slim;
            },
        );
        this.publish('entity', changed, false);
        this.#stateChangedBatchedUpdates.clear();
    }, 1000);

    onStateChanged(event: HassStateChangedEvent): void {
        this.#stateChangedBatchedUpdates.set(
            event.entity_id,
            event.event.new_state,
        );
        this.#throttledStateChangedPublish();
    }

    onStatesLoaded(entities: HassEntityStates): void {
        const slimEntities: { [entity_id: string]: SlimHassEntity } = {};
        Object.keys(entities).forEach((entityId) => {
            slimEntities[entityId] = toSlimEntity(
                entityId,
                entities[entityId],
                this.#allowlist,
            );
        });
        this.#snapshot = slimEntities;
        this.publish('entities', slimEntities);
    }
}
