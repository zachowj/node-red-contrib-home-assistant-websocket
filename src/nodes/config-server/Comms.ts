import { HassEntityStates, HassServices } from 'home-assistant-js-websocket';
import { throttle } from 'lodash';

import ClientEvents from '../../common/events/ClientEvents';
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
    SlimHassDevice,
    SlimHassEntity,
    SlimHassEntityRegistryEntry,
} from '../../types/home-assistant';

/** The few entity fields the editor needs: it never gets full attributes. */
const toSlimEntity = (
    entityId: string,
    state: HassEntity | null | undefined,
): SlimHassEntity => ({
    entity_id: entityId,
    state: state?.state as string,
    attribute_names: Object.keys(state?.attributes ?? {}).sort(),
    attributes: {
        device_class: state?.attributes.device_class,
        friendly_name: state?.attributes.friendly_name,
        icon: state?.attributes.icon,
        supported_features: state?.attributes.supported_features,
        // what the `attribute` filter of light fields reads
        supported_color_modes: state?.attributes.supported_color_modes,
    },
});

export default class Comms {
    readonly #clientEvents: ClientEvents;
    readonly #homeAssistant: HomeAssistant;
    readonly #serverId: string;

    constructor(
        serverId: string,
        homeAssistant: HomeAssistant,
        clientEvents: ClientEvents,
    ) {
        this.#clientEvents = clientEvents;
        this.#homeAssistant = homeAssistant;
        this.#serverId = serverId;

        this.startListeners();
    }

    startListeners(): void {
        this.#clientEvents.addListeners(this, [
            ['ha_events:state_changed', this.onStateChanged],
            [ClientEvent.Integration, this.onIntegrationEvent],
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
    }

    onServicesUpdated(services: HassServices): void {
        this.publish('services', services);
    }

    #stateChangedBatchedUpdates: Map<string, SlimHassEntity> = new Map();
    #throttledStateChangedPublish = throttle(() => {
        this.publish(
            'entity',
            Array.from(this.#stateChangedBatchedUpdates.values()),
            false,
        );
        this.#stateChangedBatchedUpdates.clear();
    }, 1000);

    onStateChanged(event: HassStateChangedEvent): void {
        const entity = toSlimEntity(event.entity_id, event.event.new_state);
        this.#stateChangedBatchedUpdates.set(event.entity_id, entity);
        this.#throttledStateChangedPublish();
    }

    onStatesLoaded(entities: HassEntityStates): void {
        const slimEntities: { [entity_id: string]: SlimHassEntity } = {};
        Object.keys(entities).forEach((entityId) => {
            slimEntities[entityId] = toSlimEntity(entityId, entities[entityId]);
        });
        this.publish('entities', slimEntities);
    }
}
