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
    /** Sorted top-level attribute keys, without values. */
    attribute_names?: string[];
    attributes?: {
        friendly_name?: string;
        device_class?: string;
        /** An `mdi:` name the entity or its registry entry sets. */
        icon?: string;
        supported_features?: number;
        [key: string]: unknown;
    };
}

export interface HaArea {
    area_id: string;
    name: string;
    floor_id?: string | null;
    labels?: string[];
}

export interface HaDevice {
    id: string;
    area_id?: string | null;
    name?: string | null;
    name_by_user?: string | null;
    labels?: string[];
    /** The device this is a logical part of. */
    parent_device_id?: string | null;
    /** The hub it connects through. */
    via_device_id?: string | null;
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
    translation_key?: string | null;
}

/** An action as Home Assistant's `get_services` describes it. */
export interface HaService {
    name?: string;
    description?: string;
    /** What it acts on; one without `target` takes none. */
    target?: Record<string, unknown> | null;
    fields?: Record<string, unknown>;
    /** Fills the `{name}` tokens of the descriptions. */
    description_placeholders?: Record<string, unknown>;
}

/** The two kinds of device automation. */
export type DeviceKind = 'action' | 'trigger';

/** A trigger or action of a device, as Home Assistant lists it. */
export interface DeviceEvent {
    device_id: string;
    domain: string;
    type: string;
    subtype?: string;
    /** The registry id of the entity it acts on. */
    entity_id?: string;
    [key: string]: unknown;
}

/** An entry of the field list of a device trigger or action. */
export interface DeviceField {
    name: string;
    /** The older shape; newer fields have a `selector` instead. */
    type?: string;
    selector?: Record<string, unknown>;
    optional?: boolean;
    default?: unknown;
    options?: unknown[];
    valueMin?: number;
    valueMax?: number;
    description?: { suffix?: string };
}

/** An icon by state, with a default, as Home Assistant's icon files give it. */
export interface HaStateIcons {
    default?: string;
    state?: Record<string, string>;
}

/**
 * Home Assistant's icons, every one an SVG path (24×24 viewBox) in place of its
 * `mdi:` name.
 */
export interface HaIcons {
    /** `entity_component` icons: domain, then device class or `_`. */
    components: Record<string, Record<string, HaStateIcons>>;
    /** `entity` icons: platform, then domain, then translation key. */
    entities: Record<string, Record<string, Record<string, HaStateIcons>>>;
    /** The icons entities set themselves, by `mdi:` name. */
    named: Record<string, string>;
}

/** Something to pick by name: a config entry, theme, conversation agent or app. */
export interface HaChoice {
    id: string;
    name: string;
    /** The integration a config entry belongs to. */
    domain?: string;
}

export interface HaTag {
    id: string;
    name?: string;
}

/** The kinds `HaDataSource.load` asks for: what it holds isn't kept. */
export type HaLoadKind = 'tags';

/** The kinds of data that are a list of choices, loaded when first asked for. */
export const HA_CHOICE_KINDS = [
    'configEntries',
    'themes',
    'conversationAgents',
    'apps',
] as const;
export type HaChoiceKind = (typeof HA_CHOICE_KINDS)[number];

export interface HaDataMap extends Record<HaChoiceKind, HaChoice[]> {
    areas: HaArea[];
    devices: HaDevice[];
    floors: HaFloor[];
    labels: HaLabel[];
    entities: Record<string, HaEntity>;
    entityRegistry: HaEntityRegistryEntry[];
    /** Service definitions by domain, then by service. */
    services: Record<string, Record<string, HaService>>;
    /**
     * The version of the Node-RED Companion integration in Home Assistant.
     * `undefined` while it isn't known to be loaded.
     */
    integrationVersion: string;
    /** As the last `load` answered. */
    tags: HaTag[];
    /** Optional: a source without icons never has this kind. */
    icons: HaIcons;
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
     * Asks the server for data of this kind, and tells the subscribers when
     * it arrives. What the source held is dropped first, so `get` is
     * `undefined` until then. With `update`, Home Assistant reads the data
     * again and the source keeps what it holds until the answer, also if that
     * fails.
     */
    load(
        serverId: string,
        kind: HaLoadKind,
        options?: { update?: boolean },
    ): void;
    /**
     * The property paths (`state`, `attributes.brightness`) of one entity, or
     * of all of them when `entityId` isn't a known one. `undefined` until the
     * server's entities have arrived; they change with `entities`.
     */
    properties(serverId: string, entityId?: string): string[] | undefined;
    /** Whether the server's selectors show ids or names. */
    displayMode(serverId: string, selector: HaDisplaySelector): HaDisplayMode;
    /**
     * Home Assistant's strings of one category for these integrations, in the
     * editor's language; empty when it gives none.
     */
    translations(
        serverId: string,
        category: string,
        domains: string[],
    ): Promise<Record<string, string>>;
    /** An integration's documentation page; empty when there is none. */
    documentationUrl(serverId: string, domain: string): Promise<string>;
    /**
     * The triggers or actions of a device, asked for each time. Rejects with
     * an `Error` whose message is Home Assistant's, if it gave one.
     */
    deviceEvents(
        serverId: string,
        kind: DeviceKind,
        deviceId: string,
    ): Promise<DeviceEvent[]>;
    /** The extra fields of one of them. Asked for and rejects the same way. */
    deviceCapabilities(
        serverId: string,
        kind: DeviceKind,
        event: DeviceEvent,
    ): Promise<DeviceField[]>;
    /**
     * The default icon of each domain that has one, as an SVG path. Missing
     * icons are left out.
     */
    domainIcons(
        serverId: string,
        domains: string[],
    ): Promise<Record<string, string>>;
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
