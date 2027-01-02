// Get entities' rules as a condition tree that finds the same entities
import { ComparatorType } from '../../const';
import type { Rule } from '../../nodes/get-entities';
import { PropertySelectorType } from '../const';
import { comparisonToCondition } from './ifStateToConditions';
import { registryComparators } from './registry';
import type {
    Condition,
    ConditionGroup,
    ConditionValue,
    RegistryOperator,
    RegistryType,
} from './types';

/** The state rule operators that are tested the way conditions test them. */
const conditionComparators = new Set<string>([
    ComparatorType.Is,
    ComparatorType.IsNot,
    ComparatorType.IsLessThan,
    ComparatorType.IsLessThanOrEqual,
    ComparatorType.IsGreaterThan,
    ComparatorType.IsGreaterThanOrEqual,
    ComparatorType.Includes,
    ComparatorType.DoesNotInclude,
    ComparatorType.Contains,
    ComparatorType.StartsWith,
    ComparatorType.Regex,
    ComparatorType.IsTrue,
    ComparatorType.IsFalse,
]);

const registryTypes: Partial<Record<PropertySelectorType, RegistryType>> = {
    [PropertySelectorType.Device]: 'device',
    [PropertySelectorType.Area]: 'area',
    [PropertySelectorType.Floor]: 'floor',
    [PropertySelectorType.Label]: 'label',
};

// The order rules are tested in, which decides the error a search reports.
// An unknown kind of rule comes first.
const order = [
    PropertySelectorType.Label,
    PropertySelectorType.State,
    PropertySelectorType.Device,
    PropertySelectorType.Area,
    PropertySelectorType.Floor,
];

const rank = (rule: Rule) =>
    order.indexOf(rule.condition ?? PropertySelectorType.State);

function stateCondition({
    property,
    logic,
    value,
    valueType,
}: Rule): Condition | undefined {
    const entity = { condition: 'trigger_entity', state: 'new' } as const;

    if (logic === ComparatorType.JSONata) {
        // A rule with no expression passes
        if (!value) return undefined;
        // A JSONata condition skips a blank expression, where the rule failed
        // to compile it. The comment keeps that error.
        return {
            condition: 'jsonata',
            expression: value.trim() ? value : `${value}/**/`,
        };
    }

    if (conditionComparators.has(logic)) {
        return comparisonToCondition({
            property,
            // A saved rule with a blank property only reported an error. It
            // has to find nothing: `not` around a regex would pass everything
            operator: property === '' && valueType === 're' ? 'is' : logic,
            value,
            valueType,
        });
    }

    if (logic === ComparatorType.InGroup) {
        return {
            ...entity,
            property,
            operator: 'in_group',
            values: [{ value, valueType } as ConditionValue],
        };
    }

    // An operator the state rules never offered, such as is null, which can
    // come from msg.payload.rules. It passes a value that is set, as before.
    return { ...entity, property, operator: 'is_set', values: [] };
}

function ruleToCondition(rule: Rule): Condition | undefined {
    const { condition, property, logic, value, valueType } = rule;

    if (condition === undefined || condition === PropertySelectorType.State) {
        return stateCondition(rule);
    }

    const type = registryTypes[condition];
    // A rule of no known kind finds nothing, as a device with no such
    // property does
    if (!type) {
        return {
            condition: 'device',
            property: '',
            operator: 'is',
            values: [],
        };
    }

    // A comparator no registry condition has is kept, to report the same error
    const operator = (Object.entries(registryComparators).find(
        ([, comparator]) => comparator === logic,
    )?.[0] ?? logic) as RegistryOperator;

    return {
        condition: type,
        property,
        operator,
        values: [{ value, valueType } as ConditionValue],
    };
}

/**
 * The condition tree that finds what a list of rules does: every rule has to
 * pass. Evaluate it with `shortCircuit`, as testing stops at the first rule
 * that fails.
 */
export function rulesToConditions(rules: readonly Rule[]): ConditionGroup {
    return {
        condition: 'and',
        conditions: rules
            .slice()
            .sort((a, b) => rank(a) - rank(b))
            .map(ruleToCondition)
            .filter((condition) => condition !== undefined),
    };
}
