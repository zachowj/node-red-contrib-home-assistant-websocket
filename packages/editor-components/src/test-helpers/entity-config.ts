/** Sample option definitions for `ha-ws-entity-config-form`, per entity type. */
import type {
    EntityConfigEntry,
    EntityConfigField,
    EntityConfigLabels,
} from '../components/HaEntityConfigForm/HaEntityConfigForm.js';

export const entityConfigLabels: EntityConfigLabels = {
    currentValue: 'Current value, changed at runtime:',
    objectIdHelp:
        'Used only when the entity is first created in Home Assistant. Rename existing entities in Home Assistant.',
    companionAlert:
        'Entity ID needs Node-RED custom integration 4.2.0 or newer. Older versions ignore it.',
    releases: 'Update the custom integration',
    option: 'Option',
};

const select = (
    id: string,
    label: string,
    values: string[],
): EntityConfigField => ({
    id,
    label,
    type: 'select',
    values,
    optionLabels: Object.fromEntries(
        values.filter(Boolean).map((v) => [v, v.replace(/_/g, ' ')]),
    ),
});

const common: EntityConfigField[] = [
    { id: 'name', label: 'Friendly name', type: 'string' },
    { id: 'object_id', label: 'Entity ID', type: 'object_id' },
    { id: 'icon', label: 'Icon', type: 'string' },
    { id: 'entity_picture', label: 'Entity picture', type: 'string' },
];

const category = select('entity_category', 'Category', [
    '',
    'config',
    'diagnostic',
]);

const deviceClass = (...values: string[]) =>
    select('device_class', 'Device class', ['', ...values]);

const units: EntityConfigField = {
    id: 'unit_of_measurement',
    label: 'Unit of measurement',
    type: 'unit_of_measurement',
    values: { aqi: null, power: ['W', 'kW'], temperature: ['°C', '°F', 'K'] },
};

const number = (id: string, label: string): EntityConfigField => ({
    id,
    label,
    type: 'number',
});

const specific: Record<string, EntityConfigField[]> = {
    binary_sensor: [category, deviceClass('door', 'motion')],
    button: [category, deviceClass('restart', 'update')],
    number: [
        category,
        deviceClass('aqi', 'power', 'temperature'),
        units,
        number('min_value', 'Min value'),
        number('max_value', 'Max value'),
        number('step_value', 'Step'),
        select('mode', 'Mode', ['auto', 'box', 'slider']),
    ],
    select: [
        category,
        {
            id: 'options',
            label: 'Options',
            type: 'editableList',
            values: ['option1'],
        },
    ],
    sensor: [
        select('entity_category', 'Category', ['', 'diagnostic']),
        deviceClass('aqi', 'power', 'temperature'),
        units,
        select('state_class', 'State class', ['', 'measurement', 'total']),
        { id: 'last_reset', label: 'Last reset', type: 'datetime' },
    ],
    switch: [category, deviceClass('outlet', 'switch')],
    text: [
        category,
        select('mode', 'Mode', ['text', 'password']),
        number('min_length', 'Min length'),
        number('max_length', 'Max length'),
        { id: 'pattern', label: 'Pattern', type: 'string' },
    ],
    time: [],
};

export const entityConfigOptions = (type: string): EntityConfigField[] => [
    ...common,
    ...(specific[type] ?? []),
];

export const entityConfigSample: EntityConfigEntry[] = [
    { property: 'name', value: 'Kitchen Temperature' },
    { property: 'device_class', value: 'temperature' },
    { property: 'unit_of_measurement', value: '°C' },
];
