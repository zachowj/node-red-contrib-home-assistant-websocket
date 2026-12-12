import binarySensor from './binary-sensor';
import button from './button';
import number from './number';
import select from './select';
import sensor from './sensor';
import switchData from './switch';
import text from './text';

export type HaConfigOptionType =
    | 'date'
    | 'datetime'
    | 'editableList'
    | 'number'
    | 'object_id'
    | 'select'
    | 'string'
    | 'unit_of_measurement';

// Units of measurement keyed by device class; null allows any unit
export type UnitOfMeasurementValues = Record<string, string[] | null>;

export interface HaConfigOption {
    id: string;
    type: HaConfigOptionType;
    values?: string[] | UnitOfMeasurementValues;
}

export const defaultHaConfigOptions: HaConfigOption[] = [
    { id: 'name', type: 'string' },
    { id: 'object_id', type: 'object_id' },
    { id: 'icon', type: 'string' },
    { id: 'entity_picture', type: 'string' },
];

export const haConfigOptions = {
    button,
    binary_sensor: binarySensor,
    number,
    select,
    sensor,
    switch: switchData,
    text,
};
