import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    ValueEntityNode,
    ValueEntityNodeProperties,
} from '../../common/valueEntity/ValueRule';
import numberRule from './numberRule';

export type NumberNodeProperties = ValueEntityNodeProperties;
export type NumberNode = ValueEntityNode;

export const { inputs, inputSchema } = numberRule;

export default createValueEntityNode<NumberNode, NumberNodeProperties>(
    numberRule,
);
