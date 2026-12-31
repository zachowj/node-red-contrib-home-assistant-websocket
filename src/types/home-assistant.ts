import type { FieldSource } from '@ha-websocket/editor-components/field-schema';
import {
    HassEntityState as HomeAssistantEntity,
    HassEntityStateAttributeBase,
    HassEventBase,
} from 'home-assistant-js-websocket';

import { DeviceCapabilityType } from '../const';

export type HassArea = {
    aliases: string[];
    area_id: string;
    floor_id: string | null;
    icon: string | null;
    labels: string[];
    name: string;
    picture: string | null;
};

export type HassAreas = HassArea[];

export type HassDevice = {
    area_id?: string;
    config_entries?: string[];
    connections?: any[];
    disabled_by?: string;
    entry_type: string;
    id: string;
    identifiers?: string[][];
    labels: string[];
    manufacturer?: string;
    model?: string;
    name: string;
    name_by_user?: string;
    parent_device_id?: string | null;
    sw_version?: string;
    via_device_id?: string;
};

export type SlimHassDevice = Pick<
    HassDevice,
    | 'area_id'
    | 'id'
    | 'labels'
    | 'name'
    | 'name_by_user'
    | 'parent_device_id'
    | 'via_device_id'
>;

export type HassDevices = HassDevice[];

/** What `homeassistant/connection/<serverId>` says about one server */
export type ServerConnection = {
    /** `starting` while connected to a Home Assistant that isn't running yet */
    state: 'connected' | 'starting' | 'disconnected';
    /** The last one seen, so it stays through a disconnect */
    haVersion?: string;
    /** Absent when the integration isn't loaded, or isn't known to be */
    integrationVersion?: string;
};

export type HassTag = {
    id: string;
    last_scanned: string;
    name: string;
    tag_id: string;
};

export type HassTags = HassTag[];

export type HassTranslation = {
    [id: string]: string;
};

// frontend/get_translations returns one flat key -> string map
export type HassTranslations = HassTranslation;

export type HassTranslationsResponse = {
    resources: HassTranslations;
};

// manifest/get: only what the editor links to
export type HassManifestResponse = {
    documentation?: string;
};

// Something the action form suggests: all the editor gets of a config entry,
// theme, conversation agent or app
export type HassChoice = {
    id: string;
    name: string;
    domain?: string;
};

// frontend/get_icons returns icons per integration; once resolved for the
// editor, every mdi: name in it is an SVG path
export type HassIcons = Record<string, unknown>;

export type HassIconsResponse = {
    resources: HassIcons;
};

/**
 * Where an action's field reads its value: `value` is the stored value itself,
 * and for any other the stored value names what to read.
 */
export type DeviceValueType = FieldSource;

export interface HassDeviceCapability {
    name: string;
    type: DeviceCapabilityType;
    value: unknown;
    unit?: string;
    valueType?: DeviceValueType;
}
export type HassDeviceCapabilities = HassDeviceCapability[];

export interface HassDeviceTrigger {
    device_id: string;
    domain: string;
    entity_id: string;
    metadata: Record<string, unknown>;
    platform: 'device';
    type: string;
}

export type HassDeviceTriggers = HassDeviceTrigger[];

export type SubscriptionUnsubscribe = () => Promise<void>;

export type HassIntegrationEvent = {
    type: string;
    version: string;
};

export type HassDeviceAction = {
    type: string;
    device_id: string;
    entity_id: string;
    domain: string;
};

export type HassDeviceActions = HassDeviceAction[];

export type HassData = {
    [key: string]: any;
};

export type DeepReadonly<T> = T extends (...args: any[]) => any
    ? T
    : T extends ReadonlyMap<infer K, infer V>
      ? ReadonlyMap<K, DeepReadonly<V>>
      : T extends object
        ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
        : T;

export type HassEntity = Omit<HomeAssistantEntity, 'state'> & {
    original_state?: string;
    state: string | number | boolean | RegExp | string[];
};

export type HassEvent = HassEventBase & {
    event_type: string;
    event: {
        [key: string]: any;
    };
};

export type HassStateChangedEvent = HassEventBase & {
    event_type: string;
    entity_id: string;
    event: {
        entity_id: string;
        new_state: HassEntity | null;
        old_state: HassEntity | null;
    };
};

type HassEntityCategory = 'config' | 'diagnostic';

export interface HassEntityRegistryEntry {
    id: string;
    entity_id: string;
    name: string | null;
    icon: string | null;
    platform: string;
    config_entry_id: string | null;
    device_id: string | null;
    area_id: string | null;
    labels: string[];
    disabled_by: 'user' | 'device' | 'integration' | 'config_entry' | null;
    hidden_by: Exclude<HassEntityRegistryEntry['disabled_by'], 'config_entry'>;
    entity_category: HassEntityCategory | null;
    has_entity_name: boolean;
    original_name?: string;
    unique_id: string;
    translation_key?: string;
    options: Record<string, Record<string, unknown>> | null;
    categories: { [scope: string]: string };
    created_at: number;
    modified_at: number;
}

export type HassEntityRegistry = Map<string, HassEntityRegistryEntry>;

export type SlimHassEntityRegistryEntry = Pick<
    HassEntityRegistryEntry,
    | 'area_id'
    | 'device_id'
    | 'entity_id'
    | 'id'
    | 'labels'
    | 'name'
    | 'original_name'
    | 'platform'
    | 'translation_key'
>;

export interface HassFloor {
    alias: string[];
    floor_id: string;
    icon: string | null;
    level: number | null;
    name: string;
}

export interface HassLabel {
    color: string | null;
    description: string | null;
    icon: string | null;
    label_id: string;
    name: string;
}

export type SlimHassEntity = {
    entity_id: HomeAssistantEntity['entity_id'];
    state: HomeAssistantEntity['state'];
    /** Sorted top-level attribute keys of the entity, without values. */
    attribute_names: string[];
    attributes: Pick<
        HassEntityStateAttributeBase,
        'device_class' | 'friendly_name' | 'icon' | 'supported_features'
    > & {
        /** What the `attribute` filter of light fields (brightness...) reads. */
        supported_color_modes?: string[];
    };
};
