import type { ActionFormRegistries } from '@ha-websocket/editor-components/components/HaActionForm/HaActionForm';
import { deviceAreaLookup } from '@ha-websocket/editor-components/device-area';
import { isDynamicValue } from '@ha-websocket/editor-components/dynamic-value';

import type { ActionTargets } from '../shared';

/** The entity target that names every entity. */
const ALL_ENTITIES = 'all';

/**
 * The entity ids a set of targets stands for: the entities themselves,
 * and the entities of the devices, areas, floors and labels, found through the
 * registries as Home Assistant does. `undefined` when nothing is targeted.
 * Dynamic targets and `all` name no entity here, so they are left out.
 */
export function expandTargets(
    targets: ActionTargets,
    { entityRegistry, devices, areas }: ActionFormRegistries,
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
    // and so do their child devices
    for (const d of devices) {
        if (d.parent_device_id && deviceIds.has(d.parent_device_id)) {
            deviceIds.add(d.id);
        }
    }
    const areaOf = deviceAreaLookup(devices);

    const ids = new Set(
        entity.filter((id) => id !== ALL_ENTITIES && !isDynamicValue(id)),
    );
    for (const e of entityRegistry) {
        // an entity with its own area follows that area, not its device's
        const areaId = e.area_id ?? areaOf(e.device_id);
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

/**
 * Whether the targets name particular entities. A dynamic target is only filled
 * in when the node runs, and `all` stands for every entity.
 */
export function allTargetsFixed(targets: ActionTargets): boolean {
    return (
        !targets.entity?.includes(ALL_ENTITIES) &&
        !Object.values(targets).flat().some(isDynamicValue)
    );
}
