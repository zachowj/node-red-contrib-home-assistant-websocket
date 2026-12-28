// what the rows of the conditions and outputs lists offer
import { ComparatorType, TypedInputTypes } from '../../../const';
import { i18n } from '../../../editor/i18n';
import { isListComparator } from '../castState';
import { PropertyType } from '../const';

export const comparators = [
    [ComparatorType.Is, 'editor-components.common.comparator.is'],
    [ComparatorType.IsNot, 'editor-components.common.comparator.is_not'],
    [ComparatorType.IsGreaterThan, 'home-assistant.common.symbol.gt'],
    [ComparatorType.IsGreaterThanOrEqual, 'home-assistant.common.symbol.gte'],
    [ComparatorType.IsLessThan, 'home-assistant.common.symbol.lt'],
    [ComparatorType.IsLessThanOrEqual, 'home-assistant.common.symbol.lte'],
    [ComparatorType.Includes, 'editor-components.common.comparator.in'],
    [
        ComparatorType.DoesNotInclude,
        'editor-components.common.comparator.not_in',
    ],
];

const entity = { value: TypedInputTypes.Entity, label: 'entity.' };
const prevEntity = {
    value: TypedInputTypes.PrevEntity,
    label: 'prev entity.',
};
const haBoolean = {
    value: 'habool',
    label: i18n('trigger-state.label.ha_state_boolean'),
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
const orderComparators: string[] = [
    ComparatorType.IsGreaterThan,
    ComparatorType.IsGreaterThanOrEqual,
    ComparatorType.IsLessThan,
    ComparatorType.IsLessThanOrEqual,
    '>',
    '>=',
    '<',
    '<=',
];

/** The value types a comparator can be used with, its default first. */
export function valueTypesFor(comparator: string) {
    if (orderComparators.includes(comparator)) return orderTypes;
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

export const statePaths: Partial<Record<PropertyType, string>> = {
    [PropertyType.CurrentState]: 'new_state.state',
    [PropertyType.PreviousState]: 'old_state.state',
};
export const thisEntityPrefixes = ['new_state.', 'old_state.'];

export const selectItems = (options: string[][]) =>
    options.map(([value, key]) => ({
        value,
        label: i18n(key),
    }));
