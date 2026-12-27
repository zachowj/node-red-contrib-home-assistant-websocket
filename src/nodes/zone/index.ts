import { createControllerDependencies } from '../../common/controllers/helpers';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import { BaseNode, BaseNodeProperties } from '../../types/nodes';
import ZoneController from './ZoneController';

export interface ZoneNodeProperties extends BaseNodeProperties {
    entities: string[];
    event: 'enter' | 'leave' | 'enter_leave';
    zones: string[];
    exposeAsEntityConfig: string;
}

export interface ZoneNode extends BaseNode {
    config: ZoneNodeProperties;
}

export default function zoneNode(this: ZoneNode, config: ZoneNodeProperties) {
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

    const controller = new ZoneController({
        exposedNode,
        node: this,
        ...controllerDeps,
    });

    for (const entity of this.config.entities) {
        exposedNode.clientEvents.addListener(
            `ha_events:state_changed:${entity}`,
            controller.onStateChanged.bind(controller),
        );
    }
}
