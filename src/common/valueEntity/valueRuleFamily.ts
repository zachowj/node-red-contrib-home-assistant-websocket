import { ValueEntityFamily } from './createValueEntityNode';
import RuleValueController from './RuleValueController';
import {
    ValueEntityNode,
    ValueEntityNodeProperties,
    ValueRule,
} from './ValueRule';

/** The family of value entity nodes whose Set is a single value and a rule */
export function valueRuleFamily(
    rule: ValueRule,
): ValueEntityFamily<ValueEntityNode, ValueEntityNodeProperties> {
    return {
        inputs: rule.inputs,
        inputSchema: rule.inputSchema,
        createController: (options) =>
            new RuleValueController({
                ...options,
                rule,
            }),
    };
}
