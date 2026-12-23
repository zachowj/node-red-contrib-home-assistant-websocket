import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    ValueEntityNode,
    ValueEntityNodeProperties,
} from '../../common/valueEntity/ValueRule';
import selectRule from './selectRule';

export type SelectNodeProperties = ValueEntityNodeProperties;
export type SelectNode = ValueEntityNode;

export const { inputs, inputSchema } = selectRule;

export default createValueEntityNode<SelectNode, SelectNodeProperties>(
    selectRule,
);
