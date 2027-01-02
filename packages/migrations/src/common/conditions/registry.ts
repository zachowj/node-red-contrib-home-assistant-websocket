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

const listOperators: Partial<Record<RegistryOperator, RegistryOperator>> = {
    is: 'in',
    is_not: 'not_in',
    contains: 'in',
    does_not_contain: 'not_in',
    starts_with: 'in',
};

/**
 * The operators the editor doesn't offer for a property, each with the one it
 * offers in its place. `aliases` is a list of texts, the rest are one text.
 */
export const replacedOperators = (
    property?: string,
): Partial<Record<RegistryOperator, RegistryOperator>> =>
    property === 'aliases' ? listOperators : {};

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
