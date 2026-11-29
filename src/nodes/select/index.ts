import Joi from 'joi';

import {
    createControllerDependencies,
    createExposeAsControllerDependences,
} from '../../common/controllers/helpers';
import Events from '../../common/events/Events';
import { IntegrationEvent } from '../../common/integration/Integration';
import InputService, { NodeInputs } from '../../common/services/InputService';
import Status from '../../common/status/Status';
import { TypedInputTypes, ValueIntegrationMode } from '../../const';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getConfigNodes, getExposeAsConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant/index';
import {
    BaseNode,
    EntityBaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import SelectController from './SelectController';
import SelectOutputController from './SelectOutputController';

export interface SelectNodeProperties extends EntityBaseNodeProperties {
    mode: ValueIntegrationMode;
    value: string;
    valueType: string;
    available: string;
    availableType: string;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface SelectNode extends BaseNode {
    config: SelectNodeProperties;
}

export const inputs: NodeInputs = {
    value: {
        messageProp: 'payload.text',
        configProp: 'value',
        default: 'payload',
    },
    valueType: {
        messageProp: 'payload.valueType',
        configProp: 'valueType',
        default: TypedInputTypes.Message,
    },
    available: {
        messageProp: 'payload.available',
        configProp: 'available',
        default: 'true',
    },
    availableType: {
        messageProp: 'payload.availableType',
        configProp: 'availableType',
        default: TypedInputTypes.Boolean,
    },
};

export const inputSchema: Joi.ObjectSchema = Joi.object({
    value: Joi.alternatives().try(Joi.string(), Joi.number()).required(),
    valueType: Joi.string()
        .valid(
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
            TypedInputTypes.JSONata,
            TypedInputTypes.String,
        )
        .required(),
    available: Joi.alternatives()
        .try(Joi.string(), Joi.boolean(), Joi.number())
        .required(),
    availableType: Joi.string()
        .valid(
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
            TypedInputTypes.JSONata,
            TypedInputTypes.Boolean,
        )
        .required(),
});

export default function selectNode(
    this: SelectNode,
    config: SelectNodeProperties,
) {
    createNode(this, config);
    this.config = migrate(config);

    const { entityConfigNode, serverConfigNode } = getConfigNodes(this);
    const homeAssistant = getHomeAssistant(serverConfigNode);

    switch (this.config.mode) {
        case ValueIntegrationMode.Get:
        case ValueIntegrationMode.Set:
            {
                const status = new Status({
                    config: serverConfigNode.config,
                    node: this,
                });

                const controllerDeps = createControllerDependencies(
                    this,
                    homeAssistant,
                );
                const inputService = new InputService<SelectNodeProperties>({
                    inputs,
                    nodeConfig: this.config,
                    schema: inputSchema,
                });

                entityConfigNode.integration.setStatus(status);
                // eslint-disable-next-line no-new
                new SelectController({
                    inputService,
                    integration: entityConfigNode.integration,
                    node: this,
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

                const controller = new SelectOutputController({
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
}
