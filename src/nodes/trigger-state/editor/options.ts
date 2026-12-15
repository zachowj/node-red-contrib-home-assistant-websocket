// what the rows of the conditions and outputs lists offer
import { ComparatorType, TypedInputTypes } from '../../../const';
import { i18n } from '../../../editor/i18n';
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

export const valueTypes = [
    TypedInputTypes.String,
    TypedInputTypes.Number,
    TypedInputTypes.Boolean,
    TypedInputTypes.Regex,
    TypedInputTypes.JSONata,
    { value: TypedInputTypes.Entity, label: 'entity.' },
    { value: TypedInputTypes.PrevEntity, label: 'prev entity.' },
    {
        value: 'habool',
        label: 'Home Assistant State Boolean',
        hasValue: false,
    },
];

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
