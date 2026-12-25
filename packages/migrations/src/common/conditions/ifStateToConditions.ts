import type {
    Comparison,
    Condition,
    ConditionGroup,
    ConditionValue,
    Operator,
} from './types';

const casts: Record<string, Comparison['cast']> = {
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

/** A node's stored If State check, under whatever names the node has for it. */
export interface IfStateCheck {
    value: any;
    valueType: any;
    operator: any;
    stateType: any;
}

/** The condition tree that tests what an If State check and State Type did. */
export function ifStateToConditions(check: IfStateCheck): ConditionGroup {
    const {
        value: ifState,
        valueType: ifStateType,
        operator: ifStateOperator,
        stateType,
    } = check;
    const root = (...conditions: Condition[]): ConditionGroup => ({
        condition: 'and',
        conditions,
    });
    // The Home Assistant boolean type has no value of its own
    const isHaBoolean = ifStateType === 'habool';

    if (!ifState && !isHaBoolean) return root();

    if (ifStateOperator === 'jsonata') {
        return root({ condition: 'jsonata', expression: ifState });
    }

    const cast = casts[stateType];
    const leaf = (operator: string, values: any[]): Condition => ({
        condition: 'trigger_entity',
        state: 'new',
        property: 'state',
        operator: (operators[operator] ?? operator) as Operator,
        values: values as ConditionValue[],
        ...(cast && { cast }),
    });

    if (isHaBoolean) {
        const negated = ['is_not', 'does_not_include'].includes(
            ifStateOperator,
        );
        return root(leaf(negated ? 'is_false' : 'is_true', []));
    }

    if (ifStateType === 're') {
        const regex = leaf('regex', [{ value: ifState, valueType: 'str' }]);
        return root(
            ifStateOperator === 'is_not'
                ? { condition: 'not', conditions: [regex] }
                : regex,
        );
    }

    // A list typed into the node is split; a value looked up is used whole
    const isTypedList =
        ['includes', 'does_not_include'].includes(ifStateOperator) &&
        ['str', 'num', 'bool'].includes(ifStateType);
    const values = isTypedList
        ? String(ifState)
              .split(',')
              .map((value) => value.trim())
        : [ifState];

    return root(
        leaf(
            ifStateOperator,
            values.map((value) => ({ value, valueType: ifStateType })),
        ),
    );
}
