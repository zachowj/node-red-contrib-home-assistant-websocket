// Works out what the "Update HA Nodes" button will do, without touching RED, so
// that it can be tested.

import {
    type FlowNode,
    upgradeNode,
    upgradeNoticesOf,
} from '@ha-websocket/migrations';

import { NodeType } from '../const';

export type Conversion =
    | NodeType.Sensor
    | NodeType.BinarySensor
    | NodeType.Switch
    | NodeType.EntityConfig;

/**
 * What updating a node does beyond bumping its version: it is replaced by
 * another node type, or it gets an entity config.
 */
export function getConversion(node: FlowNode): Conversion | undefined {
    const { node: upgraded, conversion } = upgradeNode(node);
    if (!conversion) return;

    return conversion === 'expose'
        ? NodeType.EntityConfig
        : (upgraded.type as Conversion);
}

/** Whether updating a node gives it an upgrade notice. */
export const getsNotice = (node: FlowNode): boolean =>
    upgradeNoticesOf(upgradeNode(node).node).length > 0;

export interface UpgradeListEntry {
    id: string;
    label: string;
    typeLabel: string;
    /** The flow or subflow the node is on; unset for a config node. */
    flowId?: string;
    conversion?: Conversion;
    /** Whether it will have an upgrade notice */
    notice?: boolean;
}

export interface UpgradeGroup {
    /** Unset for the config nodes. */
    heading?: string;
    nodes: UpgradeListEntry[];
}

/** Groups nodes by flow, in the order of `flows`, with the config nodes last. */
export function groupUpgradeNodes(
    nodes: UpgradeListEntry[],
    flows: { id: string; label: string }[],
): UpgradeGroup[] {
    const groups: UpgradeGroup[] = flows.map(({ id, label }) => ({
        heading: label,
        nodes: nodes.filter((node) => node.flowId === id),
    }));
    groups.push({ nodes: nodes.filter((node) => node.flowId === undefined) });

    return groups.filter((group) => group.nodes.length > 0);
}
