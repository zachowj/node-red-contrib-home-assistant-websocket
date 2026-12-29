import binarySensor from './binary-sensor';
import button from './button';
import number from './number';
import select from './select';
import sensor from './sensor';
import switchData from './switch';
import text from './text';
import type { EntityConfigOption } from './types';

/** The options every entity type has, before its own. */
const defaultOptions: EntityConfigOption[] = [
    { id: 'name', type: 'string' },
    { id: 'object_id', type: 'object_id' },
    { id: 'icon', type: 'string' },
    { id: 'entity_picture', type: 'string' },
];

const typeOptions: Record<string, EntityConfigOption[]> = {
    button,
    binary_sensor: binarySensor,
    number,
    select,
    sensor,
    switch: switchData,
    text,
};

/** The options of an entity config of this type, in the order they show. */
export const entityConfigOptions = (
    entityType: string,
): EntityConfigOption[] =>
    entityType ? [...defaultOptions, ...(typeOptions[entityType] ?? [])] : [];
