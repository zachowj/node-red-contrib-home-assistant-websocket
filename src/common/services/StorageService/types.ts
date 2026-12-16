export interface LastPayloadData {
    state?: string | number | boolean;
    attributes?: Record<string, any>;
    available?: boolean;
    // The companion's version for `state` (input entities)
    version?: number;
}

// Entity settings changed by update-config nodes
export type RuntimeConfig = Record<string, any>;

export interface NodeData {
    isEnabled: boolean;
    lastPayload: LastPayloadData;
}

export interface StorageData {
    nodes: { [key: string]: NodeData };
    issues: { hidden: string[] };
}

export const PACKAGE_NAME = 'node-red-contrib-home-assistant-websocket';
