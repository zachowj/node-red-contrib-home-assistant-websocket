import { ComparatorType } from '../../const';
import { isNullCheck } from './operators';
import type {
    LeafCondition,
    RegistryCondition,
    RegistryOperator,
    RegistryType,
} from './types';

/** The properties each registry condition can test, in the editor's order. */
export const registryProperties: Record<RegistryType, string[]> = {
    device: [
        'hw_version',
        'id',
        'manufacturer',
        'model',
        'model_id',
        'name',
        'name_by_user',
        'serial_number',
        'sw_version',
    ],
    area: ['aliases', 'area_id', 'name'],
    floor: ['aliases', 'floor_id', 'level', 'name'],
    label: ['description', 'label_id', 'name'],
};

type Replacements = Partial<Record<RegistryOperator, RegistryOperator>>;

/** `aliases` is a list of texts: these compare one text. */
export const listOperators: Replacements = {
    is: 'in',
    is_not: 'not_in',
    contains: 'in',
    does_not_contain: 'not_in',
    starts_with: 'in',
};

/** A floor's `level` is a number: these search a text. */
const numberOperators: Replacements = {
    contains: 'is',
    does_not_contain: 'is_not',
    starts_with: 'is',
};

/** Only a number has an order. */
const orderOperators = (to: RegistryOperator): Replacements => ({
    gt: to,
    gte: to,
    lt: to,
    lte: to,
});

/** Whether Home Assistant can send `null` for a property. */
export const isNullable = (type: RegistryType, property: string): boolean =>
    !['id', 'area_id', 'floor_id', 'label_id', 'aliases'].includes(property) &&
    // A device's name can be null, the other registries' can't
    (property !== 'name' || type === 'device');

/**
 * The operators the editor doesn't offer for a property, each with the one it
 * offers in its place. A stored one still runs.
 */
export function replacedOperators(
    type: RegistryType,
    property = '',
): Replacements {
    const isList = property === 'aliases';
    return {
        ...(isList && listOperators),
        ...(property === 'level'
            ? numberOperators
            : orderOperators(isList ? 'in' : 'is')),
        ...(!isNullable(type, property) && {
            is_null: isList ? 'in' : 'is',
            is_not_null: isList ? 'not_in' : 'is_not',
        }),
    };
}

/**
 * The operators of a registry condition, in the editor's order, and the rule
 * comparator each one compares as.
 */
export const registryComparators: Record<RegistryOperator, ComparatorType> = {
    is: ComparatorType.Is,
    is_not: ComparatorType.IsNot,
    contains: ComparatorType.Contains,
    does_not_contain: ComparatorType.DoesNotContain,
    in: ComparatorType.Includes,
    not_in: ComparatorType.DoesNotInclude,
    starts_with: ComparatorType.StartsWith,
    gt: ComparatorType.IsGreaterThan,
    gte: ComparatorType.IsGreaterThanOrEqual,
    lt: ComparatorType.IsLessThan,
    lte: ComparatorType.IsLessThanOrEqual,
    is_null: ComparatorType.IsNull,
    is_not_null: ComparatorType.IsNotNull,
};

/** How many values a registry operator takes. */
export const registryValueCount = (operator: RegistryOperator): 0 | 1 =>
    isNullCheck(operator) ? 0 : 1;

export function isRegistryCondition(
    condition: LeafCondition,
): condition is RegistryCondition {
    return Object.prototype.hasOwnProperty.call(
        registryProperties,
        condition.condition,
    );
}
