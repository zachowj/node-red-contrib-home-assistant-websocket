import { NodeType } from './const';
import { convertEntity, convertExposedNode } from './convertEntity';
import { deriveId } from './deriveId';
import { getCurrentVersion, migrate } from './migrate';
import { repoint } from './repoint';

export type FlowNode = Record<string, any>;

export interface ReportEntry {
    kind: 'migrated' | 'converted' | 'added' | 'skipped' | 'failed';
    id: string;
    name: string;
    // A schema version, or a node type for a conversion
    from?: number | string;
    to?: number | string;
    warning?: string;
}

export interface UpgradedFlow {
    flow: FlowNode[];
    report: ReportEntry[];
}

export type UpgradeFlowResult = UpgradedFlow | { error: 'invalid-flow' };

const nodeTypes = new Set<string>(Object.values(NodeType));

const eventTypes = new Set<string>([
    NodeType.Device,
    NodeType.EventsAll,
    NodeType.EventsState,
    NodeType.PollState,
    NodeType.Tag,
    NodeType.Time,
    NodeType.Zone,
]);

// Has to be decided before migrating: event node migrations delete `haConfig`
function conversionOf(node: FlowNode): 'entity' | 'expose' | undefined {
    if (node.type === NodeType.Entity) return 'entity';

    if (
        eventTypes.has(node.type) &&
        node.haConfig !== undefined &&
        (node.exposeToHomeAssistant === true ||
            (node.type === NodeType.Device && !(node.version >= 1)))
    ) {
        return 'expose';
    }
}

function isNode(value: unknown): value is FlowNode {
    return (
        typeof value === 'object' &&
        value !== null &&
        typeof (value as FlowNode).type === 'string'
    );
}

// Flows are JSON, and some migrations write into the node they are given
function copy<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
}

export interface UpgradedNode {
    node: FlowNode;
    entry?: ReportEntry;
    // Set by a conversion, which also gives `node` a new id
    entityConfig?: FlowNode;
}

// The ids a converted node must not get, and where to record the one it gets
type TakenIds = {
    has: (id: string) => boolean;
    add: (id: string) => unknown;
};

/**
 * Upgrades one node, without repointing what refers to it.
 * Does not change its input.
 */
export function upgradeNode(
    original: FlowNode,
    takenIds: TakenIds = new Set([original.id]),
    subflowIds: Set<string> = new Set(),
): UpgradedNode {
    const { id, type, version: from } = original;
    if (!nodeTypes.has(type)) return { node: copy(original) };

    const entry = (
        kind: ReportEntry['kind'],
        rest: Partial<ReportEntry>,
    ): ReportEntry => ({
        kind,
        id,
        name: original.name ?? '',
        ...(from !== undefined && { from }),
        ...rest,
    });
    const unchanged = (kind: ReportEntry['kind'], warning: string) => ({
        node: copy(original),
        entry: entry(kind, { warning }),
    });

    if (from > getCurrentVersion(type as NodeType)) {
        return unchanged('skipped', 'From a newer release, left unchanged');
    }
    const conversion = conversionOf(original);
    // Entity configs are global, so instances of a subflow no longer have an
    // entity each
    const subflowWarning = subflowIds.has(original.z) && {
        warning:
            'Inside a subflow: Home Assistant gets a new entity, shared by all instances of the subflow',
    };

    try {
        // A round trip also drops the keys that migrations set to undefined
        const node = copy(migrate(copy(original)));

        if (conversion) {
            const newId = deriveId(id, takenIds);
            const converted = copy(
                conversion === 'entity'
                    ? convertEntity(node, newId)
                    : convertExposedNode(node, newId, original.haConfig),
            );
            takenIds.add(newId);

            return {
                ...converted,
                entry: entry('converted', {
                    id: newId,
                    // An exposed node keeps its type
                    ...(conversion === 'entity'
                        ? { from: type, to: converted.node.type }
                        : { to: converted.node.version }),
                    ...subflowWarning,
                }),
            };
        }

        return {
            node,
            ...(node.version !== from && {
                entry: entry('migrated', { to: node.version }),
            }),
        };
    } catch (e) {
        return unchanged('failed', e instanceof Error ? e.message : String(e));
    }
}

/**
 * Brings the Home Assistant nodes of an exported flow, or of a single node, to
 * their current schema. Does not change its input.
 */
export function upgradeFlow(input: unknown): UpgradeFlowResult {
    const nodes = Array.isArray(input) ? input : [input];
    if (!nodes.every(isNode)) return { error: 'invalid-flow' };

    const flow: FlowNode[] = [];
    const report: ReportEntry[] = [];

    const takenIds = new Set<string>(nodes.map((node) => node.id));
    const subflowIds = new Set<string>(
        nodes.filter((node) => node.type === 'subflow').map((node) => node.id),
    );
    // Old to new id of every converted node
    const newIds = new Map<string, string>();
    const entityConfigs: FlowNode[] = [];

    for (const original of nodes) {
        const { node, entry, entityConfig } = upgradeNode(
            original,
            takenIds,
            subflowIds,
        );
        flow.push(node);
        if (entry) report.push(entry);
        if (entityConfig) {
            entityConfigs.push(entityConfig);
            newIds.set(entityConfig.id, node.id);
            report.push({
                kind: 'added',
                id: entityConfig.id,
                name: entityConfig.name,
                to: entityConfig.type,
            });
        }
    }

    repoint(flow, newIds);

    return { flow: [...flow, ...entityConfigs], report };
}
