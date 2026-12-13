import { HassServices } from 'home-assistant-js-websocket';

import { getSortedPropertyPaths } from '../helpers/properties';
import {
    HassArea,
    HassFloor,
    HassLabel,
    SlimHassDevice,
    SlimHassEntity,
    SlimHassEntityRegistryEntry,
} from '../types/home-assistant';
import { i18n } from './i18n';
import { deepFind } from './utils';

const areas: { [serverId: string]: HassArea[] } = {};
const devices: { [serverId: string]: SlimHassDevice[] } = {};
const entities: {
    [serverId: string]: { [entity_id: string]: SlimHassEntity };
} = {};
const floors: { [serverId: string]: HassFloor[] } = {};
const labels: { [serverId: string]: HassLabel[] } = {};
const services: { [serverId: string]: HassServices } = {};
const entityRegistry: { [serverId: string]: SlimHassEntityRegistryEntry[] } =
    {};

interface Stores {
    areas: HassArea[];
    devices: SlimHassDevice[];
    entities: { [entity_id: string]: SlimHassEntity };
    entityRegistry: SlimHassEntityRegistryEntry[];
    floors: HassFloor[];
    labels: HassLabel[];
    services: HassServices;
}
export type StoreKind = keyof Stores;
const stores: { [K in StoreKind]: { [serverId: string]: Stores[K] } } = {
    areas,
    devices,
    entities,
    entityRegistry,
    floors,
    labels,
    services,
};

// Deltas alone leave a partial entity store, which must not pass for the data
const entitySnapshots = new Set<string>();

// Fires `<kind>/<serverId>` when a comms message changes that store. Entity
// deltas arrive throttled by the server, so at most one event per second.
export const changes = new EventTarget();

export const changeEvent = (serverId: string, kind: StoreKind) =>
    `${kind}/${serverId}`;

function changed(serverId: string, kind: StoreKind) {
    changes.dispatchEvent(new Event(changeEvent(serverId, kind)));
}

/**
 * A server's store as it is: `undefined` until its snapshot arrives, so deltas
 * don't count for entities.
 */
export function getStore<K extends StoreKind>(
    serverId: string,
    kind: K,
): Stores[K] | undefined {
    if (kind === 'entities' && !entitySnapshots.has(serverId)) return undefined;
    return stores[kind][serverId];
}

export function updateAreas(topic: string, data: HassArea[]): void {
    const serverId = parseServerId(topic);
    areas[serverId] = data;
    changed(serverId, 'areas');
}

export function updateDevices(topic: string, data: SlimHassDevice[]): void {
    const serverId = parseServerId(topic);
    devices[serverId] = data;
    changed(serverId, 'devices');
}

export function updateEntity(topic: string, data: SlimHassEntity[]): void {
    const serverId = parseServerId(topic);
    if (!entities[serverId]) entities[serverId] = {};
    data.forEach((item) => {
        entities[serverId][item.entity_id] = item;
    });
    changed(serverId, 'entities');
}

export function updateEntityRegistry(
    topic: string,
    data: SlimHassEntityRegistryEntry[],
): void {
    const serverId = parseServerId(topic);
    entityRegistry[serverId] = data;
    changed(serverId, 'entityRegistry');
}

export function updateEntities(
    topic: string,
    data: { [entity_id: string]: SlimHassEntity },
): void {
    const serverId = parseServerId(topic);
    entities[serverId] = data;
    entitySnapshots.add(serverId);
    changed(serverId, 'entities');
}

export function updateFloors(topic: string, data: HassFloor[]): void {
    const serverId = parseServerId(topic);
    floors[serverId] = data;
    changed(serverId, 'floors');
}

export function updateLabels(topic: string, data: HassLabel[]): void {
    const serverId = parseServerId(topic);
    labels[serverId] = data;
    changed(serverId, 'labels');
}

export function updateServices(topic: string, data: HassServices): void {
    const serverId = parseServerId(topic);
    services[serverId] = data;
    changed(serverId, 'services');
}

function parseServerId(topic: string) {
    const parts = topic.split('/');
    return parts[2];
}

export function getAutocomplete(serverId: string, type: any) {
    let list: string[] = [];
    switch (type) {
        case 'entities':
            if (!(serverId in entities)) return [];
            list = Object.keys(entities[serverId]).sort();
            break;
    }

    return list;
}

export type AutocompleteType =
    'entities' | 'properties' | 'trackers' | 'zones' | 'calendars';
export function getAutocompleteData(serverId: string, type: AutocompleteType) {
    let list: { value: any; label: any }[] = [];
    switch (type) {
        case 'entities': {
            if (!(serverId in entities)) return [];
            const path = 'attributes.friendly_name';
            list = Object.values(entities[serverId])
                .map((item) => {
                    return {
                        value: item.entity_id,
                        label: deepFind(path, item) || item.entity_id,
                    };
                })
                .sort(sortFriendlyName);
            break;
        }
        case 'properties': {
            if (!(serverId in entities)) return [];
            list = Object.values(entities[serverId])
                .map((item) => {
                    return {
                        value: item.entity_id,
                        label: item.state,
                    };
                })
                .sort(sortFriendlyName);
            break;
        }
        case 'trackers': {
            if (!(serverId in entities)) return [];
            const path = 'attributes.friendly_name';
            list = Object.values(entities[serverId])
                .filter(
                    (item) =>
                        item.entity_id.startsWith('person.') ||
                        item.entity_id.startsWith('device_tracker.'),
                )
                .map((item) => {
                    return {
                        value: item.entity_id,
                        label: deepFind(path, item) || item.entity_id,
                    };
                })
                .sort(sortFriendlyName);
            break;
        }
        case 'zones': {
            if (!(serverId in entities)) return [];
            const path = 'attributes.friendly_name';
            list = Object.values(entities[serverId])
                .filter((item) => item.entity_id.startsWith('zone.'))
                .map((item) => {
                    return {
                        value: item.entity_id,
                        label: deepFind(path, item) || item.entity_id,
                    };
                })
                .sort(sortFriendlyName);
            break;
        }
        case 'calendars': {
            if (!(serverId in entities)) return [];
            const path = 'attributes.friendly_name';
            list = Object.values(entities[serverId])
                .filter((item) => item.entity_id.startsWith('calendar.'))
                .map((item) => {
                    return {
                        value: item.entity_id,
                        label: deepFind(path, item) || item.entity_id,
                    };
                })
                .sort(sortFriendlyName);
            break;
        }
    }

    return list;
}

function sortFriendlyName(a: Record<string, any>, b: Record<string, any>) {
    const aName = a.label;
    const bName = b.label;
    if (aName === bName) return 0;

    return aName.localeCompare(bName);
}

export function getAreaNameById($serverId: string, areaId?: string) {
    const areas = getAreas($serverId);
    if (areaId && areas?.length) {
        const area = areas.find((a) => a.area_id === areaId);
        if (area) {
            return area.name;
        }
    }

    return i18n('ha-device.ui.no_area');
}

export function getAreas(serverId: string): HassArea[] {
    return areas[serverId] ?? [];
}

export function getDevices(serverId: string): SlimHassDevice[] {
    return devices[serverId] ?? [];
}

export function getEntity(serverId: string, entityId: string): SlimHassEntity {
    return entities[serverId][entityId];
}

export function getEntityFromRegistry(
    serverId: string,
    registryId: string,
): SlimHassEntityRegistryEntry | undefined {
    return entityRegistry[serverId].find((entry) => entry.id === registryId);
}

export function getEntityRegistry(
    serverId: string,
): SlimHassEntityRegistryEntry[] {
    return entityRegistry[serverId] ?? [];
}

export function getEntities(serverId: string): {
    [entity_id: string]: SlimHassEntity;
} {
    return entities[serverId] ?? {};
}

export function getFloors(serverId: string): HassFloor[] {
    return floors[serverId] ?? [];
}

export function getLabels(serverId: string): HassLabel[] {
    return labels[serverId] ?? [];
}

export function getProperties(serverId: string, entityId: string): string[] {
    if (!(serverId in entities)) return [];

    return getSortedPropertyPaths(
        entityId in entities[serverId]
            ? [entities[serverId][entityId]]
            : Object.values(entities[serverId]),
    );
}

export function getServices(serverId: string): HassServices {
    return services[serverId] ?? {};
}
