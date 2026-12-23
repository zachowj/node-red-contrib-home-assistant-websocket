import { ValueIntegrationMode } from '../../const';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getConfigNodes, getExposeAsConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant/index';
import { EntityConfigNode } from '../../nodes/entity-config';
import {
    createControllerDependencies,
    createExposeAsControllerDependences,
} from '../controllers/helpers';
import Events from '../events/Events';
import InputEntityIntegration from '../integration/InputEntityIntegration';
import { IntegrationEvent } from '../integration/Integration';
import InputService from '../services/InputService';
import Status from '../status/Status';
import ValueEntityController from './ValueEntityController';
import ValueEntityOutputController from './ValueEntityOutputController';
import {
    ValueEntityNode,
    ValueEntityNodeProperties,
    ValueIntegration,
    ValueRule,
} from './ValueRule';

export interface ValueEntityNodeOptions {
    /**
     * The integration the node talks to. Defaults to the entity config node's
     * own, so one-way integrations can be passed later.
     */
    getIntegration?: (entityConfigNode: EntityConfigNode) => ValueIntegration;
}

/**
 * Create the Node-RED constructor of a value entity node: Get and Set through
 * `ValueEntityController`, Listen through `ValueEntityOutputController`.
 */
export function createValueEntityNode<
    N extends ValueEntityNode,
    P extends ValueEntityNodeProperties,
>(
    rule: ValueRule,
    {
        getIntegration = (entityConfigNode) =>
            entityConfigNode.integration as InputEntityIntegration,
    }: ValueEntityNodeOptions = {},
) {
    return function valueEntityNode(this: N, config: P) {
        createNode(this, config);
        this.config = migrate(config);

        const { entityConfigNode, serverConfigNode } = getConfigNodes(this);
        const homeAssistant = getHomeAssistant(serverConfigNode);

        switch (this.config.mode) {
            case ValueIntegrationMode.Get:
            case ValueIntegrationMode.Set:
                {
                    const controllerDeps = createControllerDependencies(
                        this,
                        homeAssistant,
                    );
                    const status = new Status({
                        config: serverConfigNode.config,
                        node: this,
                    });
                    const inputService = new InputService<P>({
                        inputs: rule.inputs,
                        nodeConfig: this.config as P,
                        schema: rule.inputSchema,
                    });
                    const integration = getIntegration(entityConfigNode);
                    integration.setStatus(status);

                    // eslint-disable-next-line no-new
                    new ValueEntityController({
                        inputService,
                        integration,
                        node: this,
                        rule,
                        status,
                        ...controllerDeps,
                    });
                }
                break;
            case ValueIntegrationMode.Listen:
                {
                    const exposeAsConfigNode = getExposeAsConfigNode(
                        this.config.exposeAsEntityConfig,
                    );
                    const controllerDeps = createExposeAsControllerDependences({
                        exposeAsConfigNode,
                        homeAssistant,
                        node: this,
                        serverConfigNode,
                    });

                    const controller = new ValueEntityOutputController({
                        node: this,
                        ...controllerDeps,
                    });
                    controller.setExposeAsConfigNode(exposeAsConfigNode);

                    const entityConfigEvents = new Events({
                        node: this,
                        emitter: entityConfigNode,
                    });
                    entityConfigEvents.setStatus(controllerDeps.status);
                    entityConfigEvents.addListener(
                        IntegrationEvent.ValueChange,
                        controller.onValueChange.bind(controller),
                    );
                }
                break;
        }
    };
}
