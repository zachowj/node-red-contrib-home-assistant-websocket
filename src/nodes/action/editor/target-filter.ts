import type { ActionFormRegistries } from '@ha-websocket/editor-components/components/HaActionForm/HaActionForm';
import type { TargetType } from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';
import { deviceAreaLookup } from '@ha-websocket/editor-components/device-area';

import type { ActionTargetFilter } from './targets';

/** The kinds of target picked by id. */
type TargetKind = Exclude<TargetType, 'substring' | 'regex'>;

/** Whether `bitmask` has any of the features, or all of a nested group. */
function supportsFeatures(
    bitmask: number,
    required: (number | number[])[],
): boolean {
    return (
        required.length === 0 ||
        required.some((feature) =>
            [feature].flat().every((bit) => (bitmask & bit) !== 0),
        )
    );
}

/**
 * The ids an action's target filters leave to pick: the entities matching any
 * of them, and the devices, areas, floors and labels those belong to.
 * `undefined` without filters, which offers everything.
 */
export function allowedTargetIds(
    filters: ActionTargetFilter[],
    {
        entities,
        entityRegistry,
        devices,
        areas,
        floors,
        labels,
    }: ActionFormRegistries,
): Record<TargetKind, string[]> | undefined {
    if (filters.length === 0) return undefined;

    const registry = new Map(entityRegistry.map((e) => [e.entity_id, e]));
    const areaOf = deviceAreaLookup(devices);
    const allowed = {
        entity: new Set<string>(),
        device: new Set<string>(),
        area: new Set<string>(),
        floor: new Set<string>(),
        label: new Set<string>(),
    };
    const addLabels = (ids: string[] = []) => {
        for (const id of ids) {
            if (labels.some((label) => label.label_id === id)) {
                allowed.label.add(id);
            }
        }
    };

    for (const filter of filters) {
        const {
            integration,
            domain,
            device_class: deviceClass,
            supported_features: supportedFeatures,
        } = filter;

        for (const { entity_id: entityId, attributes } of entities) {
            const entity = registry.get(entityId);
            if (integration && entity?.platform !== integration) continue;
            if (domain?.length && !domain.includes(entityId.split('.')[0])) {
                continue;
            }
            // an entity that reports no device class or features passes
            if (
                deviceClass?.length &&
                attributes?.device_class !== undefined &&
                !deviceClass.includes(attributes?.device_class)
            ) {
                continue;
            }
            if (
                supportedFeatures !== undefined &&
                attributes?.supported_features !== undefined &&
                !supportsFeatures(
                    attributes?.supported_features,
                    supportedFeatures,
                )
            ) {
                continue;
            }

            allowed.entity.add(entityId);
            // only the registry says what an entity belongs to
            if (!entity) continue;
            addLabels(entity.labels);

            const device = devices.find((d) => d.id === entity.device_id);
            if (device) {
                allowed.device.add(device.id);
                addLabels(device.labels);
            }
            // targeting a parent device reaches its children's entities
            const parent = devices.find(
                (d) => d.id === device?.parent_device_id,
            );
            if (parent) {
                allowed.device.add(parent.id);
                addLabels(parent.labels);
            }

            const areaId = entity.area_id ?? areaOf(device?.id);
            const area = areas.find((a) => a.area_id === areaId);
            if (!area) continue;
            allowed.area.add(area.area_id);
            addLabels(area.labels);

            const floor = floors.find((f) => f.floor_id === area.floor_id);
            if (floor) allowed.floor.add(floor.floor_id);
        }
    }

    return {
        entity: [...allowed.entity],
        device: [...allowed.device],
        area: [...allowed.area],
        floor: [...allowed.floor],
        label: [...allowed.label],
    };
}
