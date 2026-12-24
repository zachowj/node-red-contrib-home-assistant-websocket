export interface LastPayloadData {
    // `null` is Home Assistant's "unknown"
    state?: string | number | boolean | null;
    attributes?: Record<string, any>;
    available?: boolean;
    // The companion's version for `state` (input entities)
    version?: number;
}

export interface RuntimeSetting {
    value: any;
    // The editor's value when it was changed, to tell if it's edited later
    editorValue?: any;
}

export type RuntimeConfig = Record<string, RuntimeSetting>;

export interface NodeData {
    isEnabled: boolean;
    lastPayload: LastPayloadData;
    // Entity settings changed by update-config nodes
    runtimeConfig?: RuntimeConfig;
}

export interface StorageData {
    nodes: { [key: string]: NodeData };
    issues: { hidden: string[] };
}

export const PACKAGE_NAME = 'node-red-contrib-home-assistant-websocket';
