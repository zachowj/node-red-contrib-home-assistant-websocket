import type { TargetRegistries } from './target-filter';

/** The fixed targets of an action, by kind. */
export type FixedTargets = Partial<
    Record<'entity' | 'device' | 'area' | 'floor' | 'label', string[]>
>;

/**
 * The entity ids a set of fixed targets stands for: the entities themselves,
 * and the entities of the devices, areas, floors and labels, found through the
 * registries as Home Assistant does. `undefined` when nothing is targeted.
 */
export function expandTargets(
    targets: FixedTargets,
    { entityRegistry, devices, areas }: TargetRegistries,
): string[] | undefined {
    const {
        entity = [],
        device = [],
        area = [],
        floor = [],
        label = [],
    } = targets;
    if (![entity, device, area, floor, label].some((ids) => ids.length)) {
        return undefined;
    }

    const areaIds = new Set(area);
    for (const a of areas) {
        if (a.floor_id && floor.includes(a.floor_id)) areaIds.add(a.area_id);
        if (a.labels?.some((id) => label.includes(id))) areaIds.add(a.area_id);
    }
    // devices named, or labelled, bring all their entities
    const deviceIds = new Set(device);
    for (const d of devices) {
        if (d.labels?.some((id) => label.includes(id))) deviceIds.add(d.id);
    }
    const deviceArea = new Map(devices.map((d) => [d.id, d.area_id]));

    const ids = new Set(entity);
    for (const e of entityRegistry) {
        // an entity with its own area follows that area, not its device's
        const areaId = e.area_id ?? deviceArea.get(e.device_id ?? '');
        if (
            (e.device_id && deviceIds.has(e.device_id)) ||
            (areaId && areaIds.has(areaId)) ||
            e.labels?.some((id) => label.includes(id))
        ) {
            ids.add(e.entity_id);
        }
    }
    return [...ids];
}
