import { ValueEntityFamily } from './createValueEntityNode';
import RuleValueController from './RuleValueController';
import { RuleValueNode, RuleValueNodeProperties, ValueRule } from './ValueRule';

/** The family of value entity nodes whose Set is a single value and a rule */
export function valueRuleFamily(
    rule: ValueRule,
): ValueEntityFamily<RuleValueNode, RuleValueNodeProperties> {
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
