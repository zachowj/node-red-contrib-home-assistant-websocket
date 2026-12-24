import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    RuleValueNode,
    RuleValueNodeProperties,
} from '../../common/valueEntity/ValueRule';
import { valueRuleFamily } from '../../common/valueEntity/valueRuleFamily';
import timeEntityRule from './timeEntityRule';

export type TimeEntityNodeProperties = RuleValueNodeProperties;
export type TimeEntityNode = RuleValueNode;

export const { inputs, inputSchema } = timeEntityRule;

export default createValueEntityNode<TimeEntityNode, TimeEntityNodeProperties>(
    valueRuleFamily(timeEntityRule),
);
