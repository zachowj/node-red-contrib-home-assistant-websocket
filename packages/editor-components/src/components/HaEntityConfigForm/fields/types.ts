export type EntityConfigOptionType =
    | 'datetime'
    | 'editableList'
    | 'number'
    | 'object_id'
    | 'select'
    | 'string'
    | 'unit_of_measurement';

// Units of measurement keyed by device class; null allows any unit
export type UnitOfMeasurementValues = Record<string, string[] | null>;

/** One option of an entity type. */
export interface EntityConfigOption {
    id: string;
    type: EntityConfigOptionType;
    /**
     * A `select`'s values, an `editableList`'s default, or a
     * `unit_of_measurement`'s units per device class, where `null` takes any.
     */
    values?: string[] | UnitOfMeasurementValues;
}
