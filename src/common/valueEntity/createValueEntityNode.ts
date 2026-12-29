import Joi from 'joi';

import { ValueIntegrationMode } from '../../const';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getConfigNodes } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant/index';
import { EntityConfigNode } from '../../nodes/entity-config';
import { createControllerDependencies } from '../controllers/helpers';
import { InputOutputControllerOptions } from '../controllers/InputOutputController';
import Events from '../events/Events';
import ExposedNode from '../exposedNode/ExposedNode';
import { IntegrationEvent } from '../integration/Integration';
import InputService, { NodeInputs } from '../services/InputService';
import Status from '../status/Status';
import {
    ValueEntityIntegration,
    ValueEntityNode,
    ValueEntityNodeProperties,
} from './types';
import ValueEntityController from './ValueEntityController';
import ValueEntityOutputController from './ValueEntityOutputController';

/**
 * What a node family supplies to the value entity module: its Set, with the
 * inputs that Set reads.
 */
export interface ValueEntityFamily<
    N extends ValueEntityNode,
    P extends ValueEntityNodeProperties,
> {
    inputs: NodeInputs;
    inputSchema: Joi.ObjectSchema;
    /** The controller for Get and Set modes, with the family's `onSet` */
    createController(
        options: InputOutputControllerOptions<N, P>,
    ): ValueEntityController<N, P>;
}

export interface ValueEntityNodeOptions {
    /**
     * The integration the node talks to. Defaults to the entity config node's
     * own, so one-way integrations can be passed later.
     */
    getIntegration?: (
        entityConfigNode: EntityConfigNode,
    ) => ValueEntityIntegration;
}

/**
 * Create the Node-RED constructor of a value entity node: Get and Set through
 * the family's `ValueEntityController`, Listen through
 * `ValueEntityOutputController`.
 */
export function createValueEntityNode<
    N extends ValueEntityNode,
    P extends ValueEntityNodeProperties,
>(
    family: ValueEntityFamily<N, P>,
    {
        getIntegration = (entityConfigNode) =>
            entityConfigNode.integration as ValueEntityIntegration,
    }: ValueEntityNodeOptions = {},
) {
    return function valueEntityNode(this: N, config: P) {
        createNode(this, config);
        this.config = migrate(config);
        // Some nodes were saved without a mode, which the editor shows as set
        this.config.mode ||= ValueIntegrationMode.Set;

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
                    // Get reads no inputs, so Set's hidden settings and the
                    // message can't make it fail
                    const isSet = this.config.mode === ValueIntegrationMode.Set;
                    const inputService = new InputService<P>({
                        inputs: isSet ? family.inputs : undefined,
                        nodeConfig: this.config as P,
                        schema: isSet ? family.inputSchema : undefined,
                    });
                    const integration = getIntegration(entityConfigNode);
                    integration.setStatus(status);

                    family.createController({
                        inputService,
                        integration,
                        node: this,
                        status,
                        ...controllerDeps,
                    });
                }
                break;
            case ValueIntegrationMode.Listen:
                {
                    const exposedNode = new ExposedNode({
                        node: this,
                        homeAssistant,
                        serverConfigNode,
                    });
                    const controllerDeps = createControllerDependencies(
                        this,
                        homeAssistant,
                    );
                    const controller = new ValueEntityOutputController({
                        exposedNode,
                        node: this,
                        ...controllerDeps,
                    });

                    const entityConfigEvents = new Events({
                        node: this,
                        emitter: entityConfigNode,
                    });
                    entityConfigEvents.setStatus(exposedNode.status);
                    entityConfigEvents.addListener(
                        IntegrationEvent.ValueChange,
                        controller.onValueChange.bind(controller),
                    );
                }
                break;
        }
    };
}
