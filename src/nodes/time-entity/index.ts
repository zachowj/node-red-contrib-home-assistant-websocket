import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    ValueEntityNode,
    ValueEntityNodeProperties,
} from '../../common/valueEntity/ValueRule';
import { valueRuleFamily } from '../../common/valueEntity/valueRuleFamily';
import timeEntityRule from './timeEntityRule';

export type TimeEntityNodeProperties = ValueEntityNodeProperties;
export type TimeEntityNode = ValueEntityNode;

export const { inputs, inputSchema } = timeEntityRule;

export default createValueEntityNode<TimeEntityNode, TimeEntityNodeProperties>(
    valueRuleFamily(timeEntityRule),
);
