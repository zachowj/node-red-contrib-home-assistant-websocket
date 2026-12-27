import { Node, NodeDef, NodeMessage as NodeMessageBase } from 'node-red';

import { SelectorType } from '../common/const';
import { ContextLocation } from '../common/services/NodeRedContextService';
import { TypedInputTypes } from '../const';
import { DateTimeFormatOptions } from '../types/DateTimeFormatOptions';

export interface NodeMessage extends NodeMessageBase {
    [key: string]: any;
}

export type NodeSend = (
    msg: NodeMessage | Array<NodeMessage | NodeMessage[] | null>,
) => void;
export type NodeDone = (err?: Error) => void;

export interface NodeProperties extends NodeDef {
    debugEnabled?: boolean;
    debugenabled?: boolean;
    version: number;
}

export interface BaseNodeProperties extends NodeProperties {
    server?: string;
}

export interface EntityBaseNodeProperties extends NodeProperties {
    entityType: string;
    entityConfig?: string;
}

export interface ServerNodeConfig extends NodeProperties {
    addon: boolean;
    rejectUnauthorizedCerts: boolean;
    ha_boolean: string[];
    connectionDelay: boolean;
    cacheJson: boolean;
    heartbeat: boolean;
    heartbeatInterval: number;
    areaSelector: SelectorType;
    deviceSelector: SelectorType;
    entitySelector: SelectorType;
    statusSeparator: string;
    statusYear: DateTimeFormatOptions['year'] | 'hidden';
    statusMonth: DateTimeFormatOptions['month'] | 'hidden';
    statusDay: DateTimeFormatOptions['day'] | 'hidden';
    statusHourCycle: DateTimeFormatOptions['hourCycle'] | 'default';
    statusTimeFormat: 'h:m' | 'h:m:s' | 'h:m:s.ms';
    enableGlobalContextStore: boolean;
}

export type OutputProperty = {
    property: string;
    propertyType: ContextLocation;
    value: string;
    valueType: TypedInputTypes;
};

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ServerNode<T extends {}> extends Node<T> {
    config: ServerNodeConfig;
}

export interface BaseNodeConfig extends NodeProperties {
    version: number;
    debugenabled?: boolean;
    server?: string;
    entityConfigNode?: string;
    outputs?: number;
    // TODO: Can be removed when controllers are converted to TypeScript
    exposeToHomeAssistant?: boolean;
}

export interface BaseNode extends Node {
    config: BaseNodeConfig;
    controller: any;
    /** The ids of the nodes each output is wired to. Node-RED always sets it */
    wires: string[][];
}

export interface DeviceNode extends BaseNode {
    config: BaseNodeConfig & {
        deviceType: string;
    };
}

export interface EntityNode extends Node {
    config: EntityBaseNodeProperties;
    controller: any;
}
