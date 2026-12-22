/* eslint-disable camelcase -- Home Assistant's wire format */
import type {
    HassArea,
    HassFloor,
    HassLabel,
    SlimHassDevice,
    SlimHassEntity,
    SlimHassEntityRegistryEntry,
} from '../../src/types/home-assistant';

export interface FlowNode {
    id: string;
    type: string;
    [key: string]: unknown;
}

/** `domain.object_id`, shared by entity ids and actions */
const DOMAIN_ID = /^[a-z_]+\.[a-z0-9_]+$/;

const asStrings = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string')
        : [];

/** `front_porch` -> `Front porch` */
const readable = (id: string, names: Record<string, string>) => {
    if (names[id]) return names[id];
    const text = id.replace(/_/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
};

const unique = (ids: string[]) => [...new Set(ids)];

/**
 * Registry and state data for the docs screenshots, in the shapes
 * `config-server/Comms.ts` publishes, built from the ids the example flows
 * use: so a dialog shows real names where the flow has ids. The e2e seed
 * (`test/e2e/seed.ts`) stays separate and test-only.
 *
 * `names` gives display names for ids Home Assistant generated itself (hashes,
 * not slugs), so a dialog shows what the docs text talks about.
 */
export function buildDocsSeed(
    flow: FlowNode[] | FlowNode,
    names: Record<string, string> = {},
) {
    const name = (id: string) => readable(id, names);
    const nodes = Array.isArray(flow) ? flow : [flow];
    const pick = (...keys: string[]) =>
        unique(
            nodes.flatMap((node) =>
                keys.flatMap((key) => asStrings(node[key])),
            ),
        );

    const entityIds = unique([
        ...pick('entityId'),
        ...nodes.flatMap((node) =>
            asStrings(
                (node.entities as { entity?: unknown } | undefined)?.entity,
            ),
        ),
    ]).filter((id) => DOMAIN_ID.test(id));

    const entities: Record<string, SlimHassEntity> = {};
    for (const entity_id of entityIds) {
        entities[entity_id] = {
            entity_id,
            state: 'off',
            attributes: { friendly_name: name(entity_id.split('.')[1]) },
        };
    }

    const entityRegistry: Partial<SlimHassEntityRegistryEntry>[] =
        entityIds.map((entity_id) => ({
            entity_id,
            id: `registry-${entity_id}`,
            labels: [],
            platform: 'docs',
        }));

    const services: Record<
        string,
        Record<string, { name: string; fields: object }>
    > = {};
    for (const action of nodes.map((node) => node.action)) {
        if (typeof action !== 'string' || !DOMAIN_ID.test(action)) continue;
        const [domain, service] = action.split('.');
        (services[domain] ??= {})[service] = {
            name: name(service),
            fields: {},
        };
    }

    const named = <T extends object>(key: string, idKey: string, extra: T) =>
        pick(key).map((id) => ({ [idKey]: id, name: name(id), ...extra }));
    const areas = named('areaId', 'area_id', {}) as Partial<HassArea>[];
    const floors = named('floorId', 'floor_id', {}) as Partial<HassFloor>[];
    const labels = named('labelId', 'label_id', {}) as Partial<HassLabel>[];
    const devices = named('deviceId', 'id', {
        labels: [],
    }) as Partial<SlimHassDevice>[];

    return {
        areas,
        devices,
        entities,
        entityRegistry,
        floors,
        labels,
        services,
    };
}
