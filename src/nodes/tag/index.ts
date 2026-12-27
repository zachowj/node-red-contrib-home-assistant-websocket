import { createControllerDependencies } from '../../common/controllers/helpers';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant, HaEvent } from '../../homeAssistant';
import {
    BaseNode,
    BaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import TagController from './TagController';

export interface TagNodeProperties extends BaseNodeProperties {
    tags: string[];
    devices?: string[];
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface TagNode extends BaseNode {
    config: TagNodeProperties;
}

export default function tagNode(this: TagNode, config: TagNodeProperties) {
    createNode(this, config);

    this.config = migrate(config);
    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const exposedNode = new ExposedNode({
        node: this,
        homeAssistant,
        serverConfigNode,
        statusDifferences: { showsSwitchRegistration: true },
    });
    const controllerDeps = createControllerDependencies(this, homeAssistant);

    const controller = new TagController({
        exposedNode,
        node: this,
        ...controllerDeps,
    });

    exposedNode.clientEvents.addListener(
        `ha_events:${HaEvent.TagScanned}`,
        controller.onTagScanned.bind(controller),
    );
}
