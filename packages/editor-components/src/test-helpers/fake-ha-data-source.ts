import {
    type HaDataKind,
    type HaDataMap,
    type HaDataSource,
    type HaDisplayMode,
    type HaDisplaySelector,
    type HaEntity,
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
    const listeners = new Map<string, Set<() => void>>();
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
        displayMode: (serverId, selector) =>
            modes.get(`${serverId}/${selector}`) ?? 'friendlyName',
    };
    setHaDataSource(source);

    return {
        /** Stores a snapshot and tells the subscribers, as a comms push does. */
        set<K extends HaDataKind>(
            serverId: string,
            kind: K,
            value: HaDataMap[K],
        ) {
            data.set(`${serverId}/${kind}`, value);
            listenersFor(serverId, kind).forEach((cb) => cb());
        },
        setDisplayMode(
            serverId: string,
            selector: HaDisplaySelector,
            mode: HaDisplayMode,
        ) {
            modes.set(`${serverId}/${selector}`, mode);
        },
        listenerCount: (serverId: string, kind: HaDataKind) =>
            listenersFor(serverId, kind).size,
    };
}
