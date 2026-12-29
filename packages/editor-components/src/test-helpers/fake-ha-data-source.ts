import {
    type DeviceEvent,
    type DeviceField,
    type DeviceKind,
    type HaDataKind,
    type HaDataMap,
    type HaDataSource,
    type HaDisplayMode,
    type HaDisplaySelector,
    type HaEntity,
    type HaLoadKind,
    setHaDataSource,
} from '../data/ha-data-source.js';

/** Entities as the source holds them, from `[entityId, friendlyName]` pairs. */
export function entities(
    ...list: [string, string?][]
): Record<string, HaEntity> {
    return Object.fromEntries(
        list.map(([id, name]) => [
            id,
            { entity_id: id, state: 'on', attributes: { friendly_name: name } },
        ]),
    );
}

/** Registers an in-memory data source for tests and stories. */
export function installFakeHaDataSource() {
    const data = new Map<string, unknown>();
    const modes = new Map<string, HaDisplayMode>();
    const paths = new Map<string, string[]>();
    const listeners = new Map<string, Set<() => void>>();
    const loads: { serverId: string; kind: HaLoadKind; update: boolean }[] = [];
    const translations = new Map<string, Record<string, string>>();
    const urls = new Map<string, string>();
    const deviceEvents = new Map<string, DeviceEvent[]>();
    const deviceFields = new Map<string, DeviceField[]>();
    const icons = new Map<string, Record<string, string>>();
    const listenersFor = (serverId: string, kind: HaDataKind) => {
        const key = `${serverId}/${kind}`;
        let set = listeners.get(key);
        if (!set) listeners.set(key, (set = new Set()));
        return set;
    };

    const source: HaDataSource = {
        get: <K extends HaDataKind>(serverId: string, kind: K) =>
            data.get(`${serverId}/${kind}`) as HaDataMap[K] | undefined,
        subscribe(serverId, kind, cb) {
            const set = listenersFor(serverId, kind);
            set.add(cb);
            return () => set.delete(cb);
        },
        load(serverId, kind, options = {}) {
            loads.push({ serverId, kind, update: !!options.update });
            if (options.update) return;
            data.delete(`${serverId}/${kind}`);
            listenersFor(serverId, kind).forEach((cb) => cb());
        },
        properties: (serverId, entityId = '') =>
            paths.get(`${serverId}/${entityId}`) ?? paths.get(`${serverId}/`),
        displayMode: (serverId, selector) =>
            modes.get(`${serverId}/${selector}`) ?? 'friendlyName',
        translations: async (serverId, category) =>
            translations.get(`${serverId}/${category}`) ?? {},
        documentationUrl: async (serverId, domain) =>
            urls.get(`${serverId}/${domain}`) ?? '',
        deviceEvents: async (serverId, kind, deviceId) =>
            deviceEvents.get(`${serverId}/${kind}/${deviceId}`) ?? [],
        deviceCapabilities: async (serverId, kind, event) =>
            deviceFields.get(`${serverId}/${kind}/${event.type}`) ?? [],
        domainIcons: async (serverId) => icons.get(serverId) ?? {},
    };
    setHaDataSource(source);

    return {
        /** What `load` was asked for; `set` answers it. */
        loads,
        /** Stores a snapshot and tells the subscribers, as a comms push does. */
        set<K extends HaDataKind>(
            serverId: string,
            kind: K,
            value: HaDataMap[K],
        ) {
            data.set(`${serverId}/${kind}`, value);
            listenersFor(serverId, kind).forEach((cb) => cb());
        },
        /**
         * The property paths of one entity, or without `entityId` those of
         * all. Tells nobody: `set` the entities for that.
         */
        setProperties(serverId: string, list: string[], entityId = '') {
            paths.set(`${serverId}/${entityId}`, list);
        },
        setDisplayMode(
            serverId: string,
            selector: HaDisplaySelector,
            mode: HaDisplayMode,
        ) {
            modes.set(`${serverId}/${selector}`, mode);
        },
        setTranslations(
            serverId: string,
            category: string,
            strings: Record<string, string>,
        ) {
            translations.set(`${serverId}/${category}`, strings);
        },
        /** A test that needs a slow or failing load replaces these. */
        source,
        setDeviceEvents(
            serverId: string,
            kind: DeviceKind,
            deviceId: string,
            events: DeviceEvent[],
        ) {
            deviceEvents.set(`${serverId}/${kind}/${deviceId}`, events);
        },
        /** The fields of the events of one `type`. */
        setDeviceFields(
            serverId: string,
            kind: DeviceKind,
            type: string,
            fields: DeviceField[],
        ) {
            deviceFields.set(`${serverId}/${kind}/${type}`, fields);
        },
        setDomainIcons(serverId: string, paths: Record<string, string>) {
            icons.set(serverId, paths);
        },
        setDocumentationUrl(serverId: string, domain: string, url: string) {
            urls.set(`${serverId}/${domain}`, url);
        },
        listenerCount: (serverId: string, kind: HaDataKind) =>
            listenersFor(serverId, kind).size,
    };
}
