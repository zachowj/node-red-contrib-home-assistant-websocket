import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    RuleValueNode,
    RuleValueNodeProperties,
} from '../../common/valueEntity/ValueRule';
import { valueRuleFamily } from '../../common/valueEntity/valueRuleFamily';
import textRule from './textRule';

export type TextNodeProperties = RuleValueNodeProperties;
export type TextNode = RuleValueNode;

export const { inputs, inputSchema } = textRule;

export default createValueEntityNode<TextNode, TextNodeProperties>(
    valueRuleFamily(textRule),
);
