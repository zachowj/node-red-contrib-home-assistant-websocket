import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    RuleValueNode,
    RuleValueNodeProperties,
} from '../../common/valueEntity/ValueRule';
import { valueRuleFamily } from '../../common/valueEntity/valueRuleFamily';
import selectRule from './selectRule';

export type SelectNodeProperties = RuleValueNodeProperties;
export type SelectNode = RuleValueNode;

export const { inputs, inputSchema } = selectRule;

export default createValueEntityNode<SelectNode, SelectNodeProperties>(
    valueRuleFamily(selectRule),
);
