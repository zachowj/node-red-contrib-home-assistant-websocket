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

/** Upgrade notices by node id. */
export type NoticesByNode = Record<string, string[]>;

export interface NoticeData {
    // Behavior notices the user dismissed
    dismissed: NoticesByNode;
    // Old message inputs a node received, until dismissed
    inputs: NoticesByNode;
}

export interface StorageData {
    nodes: { [key: string]: NodeData };
    issues: {
        // Node ids hidden as a whole by an older release. It stays a list of
        // strings, so that such a release can still load this data.
        hidden: string[];
        // Hidden issue types by node id
        hiddenTypes?: Record<string, string[]>;
    };
    notices?: NoticeData;
}

export const PACKAGE_NAME = 'node-red-contrib-home-assistant-websocket';
