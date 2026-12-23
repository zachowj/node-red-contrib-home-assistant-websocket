import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import {
    ValueEntityNode,
    ValueEntityNodeProperties,
} from '../../common/valueEntity/ValueRule';
import timeEntityRule from './timeEntityRule';

export type TimeEntityNodeProperties = ValueEntityNodeProperties;
export type TimeEntityNode = ValueEntityNode;

export const { inputs, inputSchema } = timeEntityRule;

export default createValueEntityNode<TimeEntityNode, TimeEntityNodeProperties>(
    timeEntityRule,
);
