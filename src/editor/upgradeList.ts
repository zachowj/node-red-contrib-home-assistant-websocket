// Works out what the "Update HA Nodes" button will do, without touching RED, so
// that it can be tested.

import { NodeType } from '../const';

// TODO: Remove the conversions for version 1.0
const exposedEventNodes: string[] = [
    NodeType.Device,
    NodeType.EventsAll,
    NodeType.EventsState,
    NodeType.PollState,
    NodeType.Tag,
    NodeType.Time,
    NodeType.Zone,
];

export type Conversion =
    | NodeType.Sensor
    | NodeType.BinarySensor
    | NodeType.Switch
    | NodeType.EntityConfig;

/**
 * What updating a node does beyond bumping its version: a legacy entity node is
 * replaced by another node type, and an exposed event node gets an entity
 * config.
 */
export function getConversion(node: {
    type: string;
    version?: number;
    entityType?: string;
    exposeToHomeAssistant?: boolean;
    haConfig?: unknown;
}): Conversion | undefined {
    if (node.type === NodeType.Entity) {
        switch (node.entityType) {
            case 'sensor':
                return NodeType.Sensor;
            case 'binary_sensor':
                return NodeType.BinarySensor;
            default:
                return NodeType.Switch;
        }
    }

    if (
        exposedEventNodes.includes(node.type) &&
        node.haConfig !== undefined &&
        (node.exposeToHomeAssistant === true ||
            (node.type === NodeType.Device && (node.version as number) < 1))
    ) {
        return NodeType.EntityConfig;
    }
}

export interface UpgradeNode {
    id: string;
    label: string;
    typeLabel: string;
    /** The flow or subflow the node is on; unset for a config node. */
    flowId?: string;
    conversion?: Conversion;
}

export interface UpgradeGroup {
    /** Unset for the config nodes. */
    heading?: string;
    nodes: UpgradeNode[];
}

/** Groups nodes by flow, in the order of `flows`, with the config nodes last. */
export function groupUpgradeNodes(
    nodes: UpgradeNode[],
    flows: { id: string; label: string }[],
): UpgradeGroup[] {
    const groups: UpgradeGroup[] = flows.map(({ id, label }) => ({
        heading: label,
        nodes: nodes.filter((node) => node.flowId === id),
    }));
    groups.push({ nodes: nodes.filter((node) => node.flowId === undefined) });

    return groups.filter((group) => group.nodes.length > 0);
}
