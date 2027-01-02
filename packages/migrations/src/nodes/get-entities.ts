import {
    isRegistryCondition,
    replacedOperators,
} from '../common/conditions/registry';
import { rulesToConditions } from '../common/conditions/rulesToConditions';
import type { Condition, ConditionGroup } from '../common/conditions/types';
import { PropertySelectorType } from '../common/const';
import {
    addNotices,
    labelRulesDiffer,
    stateRulesDiffer,
} from '../upgradeNotices';

export type Rule = {
    condition?: PropertySelectorType;
    property: string;
    logic: string;
    value: string;
    valueType: string;
};

/**
 * A list's `contains` rules as `in`, which the editor offers in their place.
 * Only stored rules: a message's are tested as they are.
 */
function askListsWithIn({ conditions, ...group }: ConditionGroup) {
    const swap = (condition: Condition): Condition => {
        if (
            !('operator' in condition) ||
            !isRegistryCondition(condition) ||
            (condition.operator !== 'contains' &&
                condition.operator !== 'does_not_contain')
        ) {
            return condition;
        }
        const operator = replacedOperators(condition.property)[
            condition.operator
        ];
        return operator ? { ...condition, operator } : condition;
    };
    // Rules make one group of leaves
    return { ...group, conditions: conditions.map(swap) };
}

export default [
    {
        version: 0,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 0,
            };
            return newSchema;
        },
    },
    {
        version: 1,
        up: (schema: any) => {
            const newSchema = {
                ...schema,
                version: 1,
                outputType: schema.output_type,
                outputEmptyResults: schema.output_empty_results,
                outputLocationType: schema.output_location_type,
                outputLocation: schema.output_location,
                outputResultsCount: schema.output_results_count,
            };
            newSchema.output_type = undefined;
            newSchema.output_empty_results = undefined;
            newSchema.output_location_type = undefined;
            newSchema.output_location = undefined;
            newSchema.output_results_count = undefined;

            return newSchema;
        },
    },
    {
        // Upgrade notices
        version: 2,
        up: (schema: any) =>
            addNotices(
                { ...schema, version: 2 },
                (stateRulesDiffer(schema.rules) ||
                    labelRulesDiffer(schema.rules)) &&
                    'state-rules',
            ),
    },
    {
        // The rules become a condition tree that finds the same entities
        version: 3,
        up: (schema: any) => ({
            ...schema,
            version: 3,
            conditions: askListsWithIn(rulesToConditions(schema.rules ?? [])),
            rules: undefined,
        }),
    },
];
