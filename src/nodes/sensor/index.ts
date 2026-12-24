import {
    SensorBaseNode,
    SensorBaseNodeProperties,
} from '../../common/controllers/SensorBaseController';
import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import { inputs, inputSchema } from '../binary-sensor';
import SensorController from './SensorController';

export type SensorNodeProperties = SensorBaseNodeProperties;

export interface SensorNode extends SensorBaseNode {
    config: SensorNodeProperties;
}

export default createValueEntityNode<SensorNode, SensorNodeProperties>({
    inputs,
    inputSchema,
    createController: (options) => new SensorController(options),
});
