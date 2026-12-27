import { createControllerDependencies } from '../../common/controllers/helpers';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import {
    BaseNode,
    BaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import { startListeners } from './events';
import EventsAllController from './EventsAllController';
import { validateConfig } from './validate';

export interface EventsAllNodeProperties extends BaseNodeProperties {
    eventType: string;
    eventData: string;
    waitForRunning: boolean;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface EventsAllNode extends BaseNode {
    config: EventsAllNodeProperties;
}

export const HA_CLIENT = 'home_assistant_client';

export default function eventsAllNode(
    this: EventsAllNode,
    config: EventsAllNodeProperties,
) {
    createNode(this, config);

    this.config = migrate(config);

    validateConfig(this.config);

    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const exposedNode = new ExposedNode({
        node: this,
        homeAssistant,
        serverConfigNode,
    });
    const controllerDeps = createControllerDependencies(this, homeAssistant);

    const controller = new EventsAllController({
        exposedNode,
        node: this,
        ...controllerDeps,
    });

    startListeners(exposedNode.clientEvents, controller, homeAssistant, this);
}
