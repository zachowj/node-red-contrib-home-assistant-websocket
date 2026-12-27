import type { ConditionGroup } from '../../common/conditions/types';
import { createControllerDependencies } from '../../common/controllers/helpers';
import ConfigError from '../../common/errors/ConfigError';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import { StatusColor, StatusShape } from '../../common/status/Status';
import { TimeUnit, TypedInputTypes } from '../../const';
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
import PollStateController from './PollStateController';

export interface PollStateNodeProperties extends BaseNodeProperties {
    updateInterval: string;
    updateIntervalType: TypedInputTypes.Number | TypedInputTypes.JSONata;
    updateIntervalUnits: TimeUnit.Seconds | TimeUnit.Minutes | TimeUnit.Hours;
    outputInitially: boolean;
    outputOnChanged: boolean;
    entityId: string;
    conditions: ConditionGroup;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface PollStateNode extends BaseNode {
    config: PollStateNodeProperties;
}

export default function pollStateNode(
    this: PollStateNode,
    config: PollStateNodeProperties,
) {
    createNode(this, config);

    this.config = migrate(config);

    if (!this.config?.entityId) {
        const error = new ConfigError('poll-state.error.entity_id_required');
        this.status({
            fill: StatusColor.Red,
            shape: StatusShape.Ring,
            text: error.statusMessage,
        });
        throw error;
    }

    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const exposedNode = new ExposedNode({
        node: this,
        homeAssistant,
        serverConfigNode,
    });
    const controllerDeps = createControllerDependencies(this, homeAssistant);
    const controller = new PollStateController({
        haBooleans: serverConfigNode.config.ha_boolean,
        exposedNode,
        node: this,
        ...controllerDeps,
    });

    startListeners({
        clientEvents: exposedNode.clientEvents,
        config: this.config,
        controller,
        homeAssistant,
        node: this,
        status: exposedNode.status,
    });
}
