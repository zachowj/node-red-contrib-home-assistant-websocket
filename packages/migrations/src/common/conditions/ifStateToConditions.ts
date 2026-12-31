import type {
    Comparison,
    Condition,
    ConditionGroup,
    ConditionValue,
    Operator,
} from './types';

export const casts: Record<string, Comparison['cast']> = {
    num: 'number',
    bool: 'boolean',
    habool: 'ha_boolean',
};

// The keys that aren't an operator of a condition. The last five were only
// stored by very old flows.
const operators: Record<string, Operator> = {
    includes: 'in',
    does_not_include: 'not_in',
    cont: 'contains',
    greater_than: 'gt',
    less_than: 'lt',
    '>': 'gt',
    '>=': 'gte',
    '<': 'lt',
    '<=': 'lte',
};

/** The comparators that pass when the value isn't the one given. */
export const negatedComparators = ['is_not', 'does_not_include'];

/** A comparison stored in the old format, on a property of the entity. */
export interface OldComparison {
    property: string;
    operator: any;
    value: any;
    valueType: any;
    cast?: Comparison['cast'];
}

/**
 * The condition that tests what an old comparison of a property of the
 * entity did. JSONata isn't a comparison and isn't handled here.
 */
export function comparisonToCondition({
    property,
    operator,
    value,
    valueType,
    cast,
}: OldComparison): Condition {
    const leaf = (name: string, values: any[]): Condition => ({
        condition: 'trigger_entity',
        state: 'new',
        property,
        operator: (operators[name] ?? name) as Operator,
        values: values as ConditionValue[],
        ...(cast && { cast }),
    });

    // The Home Assistant boolean type has no value of its own
    if (valueType === 'habool') {
        const negated = negatedComparators.includes(operator);
        return leaf(negated ? 'is_false' : 'is_true', []);
    }

    if (valueType === 're') {
        const regex = leaf('regex', [{ value, valueType: 'str' }]);
        return operator === 'is_not'
            ? { condition: 'not', conditions: [regex] }
            : regex;
    }

    // A list typed into the node is split; a value looked up is used whole
    const isTypedList =
        ['includes', 'does_not_include'].includes(operator) &&
        ['str', 'num', 'bool'].includes(valueType);
    const values = isTypedList
        ? String(value)
              .split(',')
              .map((item) => item.trim())
        : [value];

    return leaf(
        operator,
        values.map((item) => ({ value: item, valueType })),
    );
}

/** A node's stored If State check, under whatever names the node has for it. */
export interface IfStateCheck {
    value: any;
    valueType: any;
    operator: any;
    stateType: any;
}

/** The condition tree that tests what an If State check and State Type did. */
export function ifStateToConditions(check: IfStateCheck): ConditionGroup {
    const { value, valueType, operator, stateType } = check;
    const root = (...conditions: Condition[]): ConditionGroup => ({
        condition: 'and',
        conditions,
    });

    if (!value && valueType !== 'habool') return root();

    if (operator === 'jsonata') {
        return root({ condition: 'jsonata', expression: value });
    }

    return root(
        comparisonToCondition({
            property: 'state',
            operator,
            value,
            valueType,
            cast: casts[stateType],
        }),
    );
}
