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

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
const SERVICE = /^[a-z_]+\.[a-z0-9_]+$/;

const asStrings = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string')
        : [];

/**
 * Display names for ids an example has from Home Assistant itself (they are
 * hashes, not slugs), so a dialog shows what the docs text talks about.
 */
const KNOWN_NAMES: Record<string, string> = {
    '75a88dfa58844f8aad752dde5bc51fc7': 'Laundry Room',
};

/** `front_porch` -> `Front porch` */
const readable = (id: string) => {
    if (KNOWN_NAMES[id]) return KNOWN_NAMES[id];
    const text = id.replace(/_/g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
};

const unique = (ids: string[]) => [...new Set(ids)];

/**
 * Registry and state data for the docs screenshots, in the shapes
 * `config-server/Comms.ts` publishes, built from the ids the example flows
 * use: so a dialog shows real names where the flow has ids. The e2e seed
 * (`test/e2e/seed.ts`) stays separate and test-only.
 */
export function buildDocsSeed(flow: FlowNode[] | FlowNode) {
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
    ]).filter((id) => ENTITY_ID.test(id));

    const entities: Record<string, SlimHassEntity> = {};
    for (const entity_id of entityIds) {
        entities[entity_id] = {
            entity_id,
            state: 'off',
            attributes: { friendly_name: readable(entity_id.split('.')[1]) },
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
        if (typeof action !== 'string' || !SERVICE.test(action)) continue;
        const [domain, service] = action.split('.');
        (services[domain] ??= {})[service] = {
            name: readable(service),
            fields: {},
        };
    }

    const areas: Partial<HassArea>[] = pick('areaId').map((area_id) => ({
        area_id,
        name: readable(area_id),
    }));
    const floors: Partial<HassFloor>[] = pick('floorId').map((floor_id) => ({
        floor_id,
        name: readable(floor_id),
    }));
    const labels: Partial<HassLabel>[] = pick('labelId').map((label_id) => ({
        label_id,
        name: readable(label_id),
    }));
    const devices: Partial<SlimHassDevice>[] = pick('deviceId').map((id) => ({
        id,
        name: readable(id),
        labels: [],
    }));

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
