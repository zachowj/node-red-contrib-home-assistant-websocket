// The inputs that 0.89.x had, which become `entities` and `conditions`
// TODO: Remove in version 2.0
import Joi from 'joi';

import type {
    Condition,
    ConditionGroup,
    TriggerEntityCondition,
} from '../../common/conditions/types';
import { IdSelectorType } from '../../common/const';
import InputError from '../../common/errors/InputError';
import { DataSource, ParsedMessage } from '../../common/services/InputService';
import { comparisonToCondition, OldComparison } from '../../helpers/migrate';

// The values of `payload.entityIdFilterType`
const FILTER_TYPES = ['exact', 'substring', 'regex', 'list'];

const COMPARISON_KEYS = [
    'property',
    'comparator',
    'value',
    'valueType',
] as const;

export const oldInputs = {
    entityId: {
        messageProp: ['payload.entityId', 'payload.entity_id'],
    },
    entityIdFilterType: { messageProp: 'payload.entityIdFilterType' },
    property: { messageProp: 'payload.property' },
    comparator: { messageProp: 'payload.comparator' },
    value: { messageProp: 'payload.value' },
    valueType: { messageProp: 'payload.valueType' },
};

export const oldInputSchema = (entriesSchema: Joi.ArraySchema) => ({
    entityId: Joi.alternatives().try(Joi.string().allow(''), entriesSchema),
    entityIdFilterType: Joi.string().valid(...FILTER_TYPES),
    property: Joi.string(),
    // The comparators that have a condition operator
    comparator: Joi.string().valid(
        'is',
        'is_not',
        'lt',
        'lte',
        'gt',
        'gte',
        'includes',
        'does_not_include',
        'cont',
        'starts_with',
        'regex',
        'is_true',
        'is_false',
        'jsonata',
    ),
    value: Joi.alternatives().try(Joi.string().allow(''), Joi.number()),
    valueType: Joi.string(),
});

/**
 * Makes `entities` of the old entity keys. Where the message has the new key, it
 * wins, and the old ones aren't read, so they aren't validated either.
 */
export function applyOldInputs(parsedMessage: ParsedMessage): void {
    const { conditions, entities, entityId, entityIdFilterType } =
        parsedMessage;
    if (conditions.source === DataSource.Message) {
        COMPARISON_KEYS.forEach((key) => {
            parsedMessage[key].value = undefined;
        });
    }
    if (entities.source === DataSource.Message) {
        entityId.value = entityIdFilterType.value = undefined;
        return;
    }
    if (!entityId.value) return;

    const id = entityId.value;
    const selectors: Record<string, IdSelectorType> = {
        substring: IdSelectorType.Substring,
        regex: IdSelectorType.Regex,
    };
    const filterType = entityIdFilterType.value ?? 'exact';
    entities.value = {
        [selectors[filterType] ?? IdSelectorType.Entity]:
            filterType === 'list' ? id : [id],
    };
    entities.source = DataSource.Transformed;
}

// Whether the message has the key, whether or not it was read
const isSent = (field?: ParsedMessage[string]): boolean =>
    !!field && field.source !== DataSource.Missing;

export const hasOldEntities = (parsedMessage: ParsedMessage): boolean =>
    isSent(parsedMessage.entityId) || isSent(parsedMessage.entityIdFilterType);

export const hasOldComparison = (parsedMessage: ParsedMessage): boolean =>
    COMPARISON_KEYS.some((key) => isSent(parsedMessage[key]));

/** The node's comparison, if its conditions are one test of the entity. */
function nodeComparison(
    root: ConditionGroup,
): { leaf: TriggerEntityCondition; negated: boolean } | undefined {
    if (root.condition === 'not' || root.conditions.length !== 1) return;

    let condition: Condition = root.conditions[0];
    // An upgraded `is not` regex is a negated `regex`
    const negated =
        condition.condition === 'not' && condition.conditions.length === 1;
    if (condition.condition === 'not') {
        if (!negated || condition.enabled === false) return;
        condition = condition.conditions[0];
        if (
            condition.condition !== 'trigger_entity' ||
            condition.operator !== 'regex'
        ) {
            return;
        }
    }
    if (condition.condition !== 'trigger_entity') return;
    if (condition.enabled === false) return;

    return { leaf: condition, negated };
}

// The reverse of `comparisonToCondition`
function toOldComparison(
    leaf: TriggerEntityCondition,
    negated: boolean,
): OldComparison {
    const { property, operator, values, cast } = leaf;
    const names: Record<string, string> = {
        in: 'includes',
        not_in: 'does_not_include',
        contains: 'cont',
    };
    const comparison = {
        property,
        cast,
        operator: names[operator] ?? operator,
        value: values.map((v) => v.value).join(','),
        valueType: values[0]?.valueType as string,
    };

    if (operator === 'is_true' || operator === 'is_false') {
        comparison.operator = operator === 'is_true' ? 'is' : 'is_not';
        comparison.valueType = 'habool';
    } else if (operator === 'regex' && comparison.valueType === 'str') {
        comparison.operator = negated ? 'is_not' : 'is';
        comparison.valueType = 're';
    }

    return comparison;
}

/**
 * The condition tree of the old comparison keys. What a message leaves out comes
 * from the node's condition.
 */
export function oldConditions(
    parsedMessage: ParsedMessage,
    nodeConditions: ConditionGroup,
): ConditionGroup {
    const [property, comparator, value, valueType] = COMPARISON_KEYS.map(
        (key) => parsedMessage[key].value,
    );
    const and = (...conditions: Condition[]): ConditionGroup => ({
        condition: 'and',
        conditions,
    });
    let old: OldComparison = {
        property,
        operator: comparator,
        value,
        valueType,
    };

    if (COMPARISON_KEYS.some((key) => parsedMessage[key].value === undefined)) {
        const node = nodeComparison(nodeConditions);
        if (!node) {
            throw new InputError(
                'ha-wait-until.error.comparison_removed',
                'home-assistant.status.error',
            );
        }
        // Keeps a list of values as the node has it
        if (
            comparator === undefined &&
            value === undefined &&
            valueType === undefined
        ) {
            const leaf = { ...node.leaf, property };
            return and(
                node.negated ? { condition: 'not', conditions: [leaf] } : leaf,
            );
        }
        const saved = toOldComparison(node.leaf, node.negated);
        old = {
            property: property ?? saved.property,
            operator: comparator ?? saved.operator,
            value: value ?? saved.value,
            valueType: valueType ?? saved.valueType,
            cast: saved.cast,
        };
    }

    if (old.operator === 'jsonata') {
        // A blank expression always passed
        return old.value
            ? and({ condition: 'jsonata', expression: String(old.value) })
            : and();
    }

    return and(comparisonToCondition({ ...old, value: String(old.value) }));
}
