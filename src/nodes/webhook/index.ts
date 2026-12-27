import { createControllerDependencies } from '../../common/controllers/helpers';
import Events from '../../common/events/Events';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import { IntegrationEvent } from '../../common/integration/Integration';
import State from '../../common/State';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import {
    BaseNode,
    BaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import WebhookController from './WebhookController';
import WebhookIntegration from './WebhookIntegration';

export interface WebhookNodeProperties extends BaseNodeProperties {
    webhookId: string;
    method_get: boolean;
    method_head: boolean;
    method_put: boolean;
    method_post: boolean;
    local_only: boolean;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface WebhookNode extends BaseNode {
    config: WebhookNodeProperties;
}

export default function webhookNode(
    this: WebhookNode,
    config: WebhookNodeProperties,
) {
    createNode(this, config);
    this.config = migrate(config);

    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const exposedNode = new ExposedNode({
        node: this,
        homeAssistant,
        serverConfigNode,
        statusDifferences: {
            hidesConnection: true,
            hidesListenerErrors: true,
            showsSwitchRegistration: true,
        },
    });
    const nodeEvents = new Events({ node: this, emitter: this });
    nodeEvents.setStatus(exposedNode.status);

    const controllerDeps = createControllerDependencies(this, homeAssistant);
    const integration = new WebhookIntegration({
        node: this,
        clientEvents: exposedNode.clientEvents,
        homeAssistant,
        state: new State(this),
    });
    integration.setStatus(exposedNode.status);

    const controller = new WebhookController({
        exposedNode,
        node: this,
        ...controllerDeps,
    });

    nodeEvents.addListener(
        IntegrationEvent.Trigger,
        controller.onReceivedMessage.bind(controller),
    );

    integration.init();
}
