import { createControllerDependencies } from '../../common/controllers/helpers';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant/index';
import {
    BaseNode,
    BaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import { startListener } from './events';
import TimeController from './TimeController';

export interface TimeNodeProperties extends BaseNodeProperties {
    entityId: string;
    property: string;
    offset: string;
    offsetType: string;
    offsetUnits: string;
    randomOffset: boolean;
    repeatDaily: boolean;
    sunday: boolean;
    monday: boolean;
    tuesday: boolean;
    wednesday: boolean;
    thursday: boolean;
    friday: boolean;
    saturday: boolean;
    ignorePastDate: boolean;
    ignoreUnknownUnavailable: boolean;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface TimeNode extends BaseNode {
    config: TimeNodeProperties;
}

export default function timeNode(this: TimeNode, config: TimeNodeProperties) {
    createNode(this, config);
    this.config = migrate(config);

    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const exposedNode = new ExposedNode({
        node: this,
        homeAssistant,
        serverConfigNode,
    });
    const controllerDeps = createControllerDependencies(this, homeAssistant);

    const controller = new TimeController({
        exposedNode,
        node: this,
        ...controllerDeps,
    });

    startListener(exposedNode.clientEvents, controller, homeAssistant, this);
}
