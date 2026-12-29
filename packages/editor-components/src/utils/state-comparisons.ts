// What the rows of trigger-state's lists offer: comparators, the value types of
// each, and the state paths
import {
    comparatorGroup,
    ComparatorType,
    isListComparator,
    PropertyType,
    TypedInputTypes,
} from '@ha-websocket/migrations';

import { t } from './translate.js';

const comparatorLabels: [ComparatorType, () => string][] = [
    [ComparatorType.Is, () => t('common.comparator.is')],
    [ComparatorType.IsNot, () => t('common.comparator.is_not')],
    [ComparatorType.IsGreaterThan, () => '>'],
    [ComparatorType.IsGreaterThanOrEqual, () => '>='],
    [ComparatorType.IsLessThan, () => '<'],
    [ComparatorType.IsLessThanOrEqual, () => '<='],
    [ComparatorType.Includes, () => t('common.comparator.in')],
    [ComparatorType.DoesNotInclude, () => t('common.comparator.not_in')],
];

/** The translated name of a comparator, or `undefined` for one not offered. */
export const comparatorLabel = (comparator: string): string | undefined =>
    comparatorLabels.find(([type]) => type === comparator)?.[1]();

export const comparatorItems = () =>
    comparatorLabels.map(([value, label]) => ({ value, label: label() }));

const entity = { value: TypedInputTypes.Entity, label: 'entity.' };
const prevEntity = {
    value: TypedInputTypes.PrevEntity,
    label: 'prev entity.',
};
const haBoolean = {
    value: 'habool',
    get label() {
        return t('common.haStateBoolean');
    },
    hasValue: false,
};

const equalityTypes = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.Regex,
    TypedInputTypes.JSONata,
    entity,
    prevEntity,
];
const orderTypes = [
    TypedInputTypes.Number,
    TypedInputTypes.JSONata,
    entity,
    prevEntity,
];
const listTypes = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.JSONata,
    entity,
    prevEntity,
    haBoolean,
];

// older rows store the symbol
const orderSymbols = ['>', '>=', '<', '<='];

/** The value types a comparator can be used with, its default first. */
export function valueTypesFor(comparator: string) {
    if (
        comparatorGroup(comparator) === 'ordered' ||
        orderSymbols.includes(comparator)
    )
        return orderTypes;
    return isListComparator(comparator) ? listTypes : equalityTypes;
}

/** The value type to keep after the user picks a comparator. */
export function valueTypeFor(
    comparator: string,
    type: TypedInputTypes,
): TypedInputTypes {
    const types = valueTypesFor(comparator).map((option) =>
        typeof option === 'string' ? option : option.value,
    );
    return (types.includes(type) ? type : types[0]) as TypedInputTypes;
}

/** The property path of each property type that is a state itself. */
export const statePaths: Partial<Record<string, string>> = {
    [PropertyType.CurrentState]: 'new_state.state',
    [PropertyType.PreviousState]: 'old_state.state',
};
export const thisEntityPrefixes = ['new_state.', 'old_state.'];
