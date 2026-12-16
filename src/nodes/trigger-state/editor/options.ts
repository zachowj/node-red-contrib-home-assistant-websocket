// what the rows of the conditions and outputs lists offer
import { ComparatorType, TypedInputTypes } from '../../../const';
import { i18n } from '../../../editor/i18n';
import { isListComparator } from '../castState';
import { PropertyType } from '../const';

export const comparators = [
    [ComparatorType.Is, 'comparator_option.is'],
    [ComparatorType.IsNot, 'comparator_option.is_not'],
    [ComparatorType.IsGreaterThan, 'comparator_option.greater_than'],
    [
        ComparatorType.IsGreaterThanOrEqual,
        'comparator_option.greater_than_or_equal_to',
    ],
    [ComparatorType.IsLessThan, 'comparator_option.less_than'],
    [
        ComparatorType.IsLessThanOrEqual,
        'comparator_option.less_than_or_equal_to',
    ],
    [ComparatorType.Includes, 'comparator_option.includes'],
    [ComparatorType.DoesNotInclude, 'comparator_option.does_not_include'],
];

const entity = { value: TypedInputTypes.Entity, label: 'entity.' };
const prevEntity = {
    value: TypedInputTypes.PrevEntity,
    label: 'prev entity.',
};
const haBoolean = {
    value: 'habool',
    label: 'Home Assistant State Boolean',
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
        label: i18n(`trigger-state.label.${key}`),
    }));
