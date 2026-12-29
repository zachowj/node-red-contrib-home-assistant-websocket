import type { EntityConfigOption } from './types';

export default [
    {
        id: 'entity_category',
        type: 'select',
        values: ['', 'config', 'diagnostic'],
    },
    {
        id: 'device_class',
        type: 'select',
        values: ['', 'outlet', 'switch'],
    },
] as EntityConfigOption[];
