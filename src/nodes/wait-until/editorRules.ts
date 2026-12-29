import {
    type ComparatorGroup,
    comparatorGroup,
} from '@ha-websocket/migrations';

import { ComparatorType, TypedInputTypes } from '../../const';

const ENTITY = { value: 'entity', label: 'entity.' };
const REFERENCES = [
    TypedInputTypes.JSONata,
    TypedInputTypes.Message,
    TypedInputTypes.Flow,
    TypedInputTypes.Global,
];

const ANY = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.Regex,
    ...REFERENCES,
    ENTITY,
];
const ORDERED = [TypedInputTypes.Number, ...REFERENCES, ENTITY];
const CONTAINS = [TypedInputTypes.String, ...REFERENCES];

const VALUE_TYPES: Record<ComparatorGroup, (string | typeof ENTITY)[]> = {
    ordered: ORDERED,
    list: CONTAINS,
    jsonata: [TypedInputTypes.JSONata],
    other: ANY,
};

export const editorRules = ({ comparator }: { comparator: string }) => ({
    // A JSONata expression reads the entity itself
    'node-input-property': {
        disabled: comparator === ComparatorType.JSONata,
    },
    'node-input-value': { types: VALUE_TYPES[comparatorGroup(comparator)] },
});
