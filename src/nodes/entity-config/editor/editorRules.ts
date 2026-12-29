import type { EntityConfigEntry } from '@ha-websocket/editor-components/components/HaEntityConfigForm/HaEntityConfigForm';
import { isValidObjectId } from '@ha-websocket/editor-components/object-id';

import type { ControlProperties } from '../../../editor/node-red/fields';

/**
 * The form follows the type, and the type row only shows while the type is
 * still to be picked: another type would be a different entity in Home
 * Assistant.
 */
export const entityTypeRule =
    (isTypeFixed: boolean) =>
    ({ entityType }: { entityType: string }): ControlProperties => ({
        'ha-entity-config-form': { entityType },
        'entity-type-row': { hidden: isTypeFixed },
    });

const findProperty = (haConfig: EntityConfigEntry[], property: string) =>
    haConfig.find((c) => c.property === property)?.value;

/** The entity ID can be used, and a select has options. */
export function isValidHaConfig(
    haConfig: EntityConfigEntry[],
    entityType: string,
): boolean {
    const objectId = findProperty(haConfig, 'object_id');
    if (typeof objectId === 'string' && !isValidObjectId(objectId)) {
        return false;
    }
    if (entityType !== 'select') return true;
    const options = findProperty(haConfig, 'options');
    return Array.isArray(options) && options.length > 0;
}

/** The config's name, else its entity's, else its type and id. */
export const configLabel = ({
    name,
    haConfig,
    entityType,
    id,
}: {
    name?: string;
    haConfig?: EntityConfigEntry[];
    entityType: string;
    id: string;
}) =>
    name ||
    (findProperty(haConfig ?? [], 'name') as string) ||
    `${entityType} ${id}`;
