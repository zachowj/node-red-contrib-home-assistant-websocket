import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    RuleValueNode,
    RuleValueNodeProperties,
} from '../../common/valueEntity/ValueRule';
import { valueRuleFamily } from '../../common/valueEntity/valueRuleFamily';
import numberRule from './numberRule';

export type NumberNodeProperties = RuleValueNodeProperties;
export type NumberNode = RuleValueNode;

export const { inputs, inputSchema } = numberRule;

export default createValueEntityNode<NumberNode, NumberNodeProperties>(
    valueRuleFamily(numberRule),
);
