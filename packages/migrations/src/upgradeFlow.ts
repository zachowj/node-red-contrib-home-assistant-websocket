import { NodeType } from './const';
import { convertEntity, convertExposedNode } from './convertEntity';
import { deriveId, type TakenIds } from './deriveId';
import { getCurrentVersion, migrate } from './migrate';
import { repoint } from './repoint';

export type FlowNode = Record<string, any>;

export const reportKinds = [
    'migrated',
    'converted',
    'added',
    'skipped',
    'failed',
] as const;

export type ReportWarning =
    | 'newer-release'
    // Converted inside a subflow
    | 'shared-entity'
    // Converted, and neither its tab nor its subflow was given
    | 'maybe-shared-entity';

export interface ReportEntry {
    kind: (typeof reportKinds)[number];
    id: string;
    name: string;
    // The schema version, unless a conversion changed the node's type
    version?: { from?: number; to?: number };
    type?: { from?: string; to: string };
    warning?: ReportWarning;
    /** The message of the error that made the upgrade fail. */
    error?: string;
}

export type ConversionKind = 'entity' | 'expose';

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
function conversionOf(node: FlowNode): ConversionKind | undefined {
    if (node.type === NodeType.Entity) return 'entity';

    if (
        eventTypes.has(node.type) &&
        // A current node can have these left over, and is already exposed
        !(node.version >= getCurrentVersion(node.type as NodeType)) &&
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
    // Both set by a conversion, which also gives `node` a new id
    conversion?: ConversionKind;
    entityConfig?: FlowNode;
}

/**
 * Upgrades one node, without repointing what refers to it.
 * Does not change its input.
 */
export function upgradeNode(
    original: FlowNode,
    takenIds: TakenIds = new Set([original.id]),
): UpgradedNode {
    const { id, type, version: from } = original;
    if (!nodeTypes.has(type)) return { node: copy(original) };

    const entry = (
        kind: ReportEntry['kind'],
        rest: Partial<ReportEntry>,
    ): ReportEntry => ({ kind, id, name: original.name ?? '', ...rest });
    const versions = (to?: number) => ({
        version: {
            ...(from !== undefined && { from }),
            ...(to !== undefined && { to }),
        },
    });
    const unchanged = (
        kind: ReportEntry['kind'],
        reason: Pick<ReportEntry, 'warning' | 'error'>,
    ) => ({
        node: copy(original),
        entry: entry(kind, { ...versions(), ...reason }),
    });

    if (from > getCurrentVersion(type as NodeType)) {
        return unchanged('skipped', { warning: 'newer-release' });
    }
    const conversion = conversionOf(original);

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

            return {
                ...converted,
                conversion,
                entry: entry('converted', {
                    id: newId,
                    // An exposed node keeps its type
                    ...(converted.node.type === type
                        ? versions(converted.node.version)
                        : { type: { from: type, to: converted.node.type } }),
                }),
            };
        }

        return {
            node,
            ...(node.version !== from && {
                entry: entry('migrated', versions(node.version)),
            }),
        };
    } catch (e) {
        return unchanged('failed', {
            error: e instanceof Error ? e.message : String(e),
        });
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
    const idsOfType = (type: string) =>
        new Set<string>(
            nodes.filter((node) => node.type === type).map((node) => node.id),
        );
    const tabIds = idsOfType('tab');
    const subflowIds = idsOfType('subflow');
    // Entity configs are global, so instances of a subflow no longer have an
    // entity each
    const sharedEntityWarning = (z?: string): ReportWarning | undefined => {
        if (!z || tabIds.has(z)) return;

        return subflowIds.has(z) ? 'shared-entity' : 'maybe-shared-entity';
    };
    // Old to new id of every converted node
    const newIds = new Map<string, string>();
    const entityConfigs: FlowNode[] = [];

    for (const original of nodes) {
        const { node, entry, entityConfig } = upgradeNode(original, takenIds);
        flow.push(node);
        if (entry) report.push(entry);
        if (entityConfig) {
            const warning = sharedEntityWarning(original.z);
            if (entry && warning) entry.warning = warning;
            takenIds.add(node.id);
            entityConfigs.push(entityConfig);
            newIds.set(entityConfig.id, node.id);
            report.push({
                kind: 'added',
                id: entityConfig.id,
                name: entityConfig.name,
                type: { to: entityConfig.type },
            });
        }
    }

    repoint(flow, newIds);

    return { flow: [...flow, ...entityConfigs], report };
}
