import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    ValueEntityNode,
    ValueEntityNodeProperties,
} from '../../common/valueEntity/ValueRule';
import { valueRuleFamily } from '../../common/valueEntity/valueRuleFamily';
import textRule from './textRule';

export type TextNodeProperties = ValueEntityNodeProperties;
export type TextNode = ValueEntityNode;

export const { inputs, inputSchema } = textRule;

export default createValueEntityNode<TextNode, TextNodeProperties>(
    valueRuleFamily(textRule),
);
