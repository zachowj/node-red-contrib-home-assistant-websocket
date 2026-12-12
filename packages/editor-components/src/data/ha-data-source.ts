/**
 * Where the lib's Home Assistant selectors get their data. The host registers
 * one source; components never fetch from Home Assistant themselves.
 *
 * Deliberately has no imports, so the editor can load it without pulling in any
 * component.
 */

export interface HaEntity {
    entity_id: string;
    state: string;
    attributes?: { friendly_name?: string; [key: string]: unknown };
}

export interface HaArea {
    area_id: string;
    name: string;
    floor_id?: string | null;
}

export interface HaDevice {
    id: string;
    area_id?: string | null;
    name?: string | null;
    name_by_user?: string | null;
    labels?: string[];
}

export interface HaFloor {
    floor_id: string;
    name: string;
}

export interface HaLabel {
    label_id: string;
    name: string;
}

export interface HaEntityRegistryEntry {
    id: string;
    entity_id: string;
    area_id?: string | null;
    device_id?: string | null;
    labels?: string[];
    name?: string | null;
    original_name?: string | null;
    platform?: string;
}

export interface HaService {
    description?: string;
}

export interface HaDataMap {
    areas: HaArea[];
    devices: HaDevice[];
    floors: HaFloor[];
    labels: HaLabel[];
    entities: Record<string, HaEntity>;
    entityRegistry: HaEntityRegistryEntry[];
    /** Service definitions by domain, then by service. */
    services: Record<string, Record<string, HaService>>;
}

export type HaDataKind = keyof HaDataMap;

/** A server config's id-or-name setting for one kind of selector. */
export type HaDisplayMode = 'id' | 'friendlyName';

/** The kinds of selector a server config has that setting for. */
export type HaDisplaySelector = 'entity' | 'device' | 'area';

export interface HaDataSource {
    /** `undefined` until data of this kind has arrived from the server. */
    get<K extends HaDataKind>(
        serverId: string,
        kind: K,
    ): HaDataMap[K] | undefined;
    /** Calls `cb` when that data changes. Returns the unsubscribe function. */
    subscribe(serverId: string, kind: HaDataKind, cb: () => void): () => void;
    /**
     * The property paths (`state`, `attributes.brightness`) of one entity, or
     * of all of them when `entityId` isn't a known one. `undefined` until the
     * server's entities have arrived; they change with `entities`.
     */
    properties(serverId: string, entityId?: string): string[] | undefined;
    /** Whether the server's selectors show ids or names. */
    displayMode(serverId: string, selector: HaDisplaySelector): HaDisplayMode;
}

// On `globalThis`: after a palette upgrade the elements still defined belong to
// an older bundle than the one that registers the source.
const SOURCE = Symbol.for('ha-ws.data-source');
const registry = globalThis as { [SOURCE]?: HaDataSource };

export function setHaDataSource(source: HaDataSource | undefined): void {
    registry[SOURCE] = source;
}

export function getHaDataSource(): HaDataSource | undefined {
    return registry[SOURCE];
}
