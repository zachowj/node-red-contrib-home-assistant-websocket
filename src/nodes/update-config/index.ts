import Joi from 'joi';

import { createControllerDependencies } from '../../common/controllers/helpers';
import InputService, { NodeInputs } from '../../common/services/InputService';
import Status from '../../common/status/Status';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getConfigNodes } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import {
    BaseNode,
    EntityBaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import UpdateConfigController from './UpdateConfigController';

export interface UpdateConfigNodeProperties extends EntityBaseNodeProperties {
    outputProperties: OutputProperty[];
}

export interface UpdateConfigNode extends BaseNode {
    config: UpdateConfigNodeProperties;
}

export const inputs: NodeInputs = {
    id: {
        messageProp: 'payload.id',
        configProp: 'entityConfig',
    },
    reset: {
        messageProp: 'payload.reset',
    },
    name: {
        messageProp: 'payload.name',
    },
    icon: {
        messageProp: 'payload.icon',
    },
    entityPicture: {
        messageProp: 'payload.entityPicture',
    },
    options: {
        messageProp: 'payload.options',
    },
    minValue: {
        messageProp: 'payload.minValue',
    },
    maxValue: {
        messageProp: 'payload.maxValue',
    },
    stepValue: {
        messageProp: 'payload.stepValue',
    },
    mode: {
        messageProp: 'payload.mode',
    },
    unitOfMeasurement: {
        messageProp: 'payload.unitOfMeasurement',
    },
};

export const inputSchema: Joi.ObjectSchema = Joi.object({
    id: Joi.string().required(),
    reset: Joi.boolean().strict(),
    name: Joi.string().allow(''),
    icon: Joi.string().allow(''),
    entityPicture: Joi.string().allow(''),
    options: Joi.array().items(Joi.string()),
    // Strict, as the values are sent to Home Assistant without conversion
    minValue: Joi.number().strict(),
    maxValue: Joi.number().strict(),
    stepValue: Joi.number().strict().positive(),
    mode: Joi.string().valid('auto', 'box', 'slider'),
    unitOfMeasurement: Joi.string(),
});

export default function UpdateConfig(
    this: UpdateConfigNode,
    config: UpdateConfigNodeProperties,
) {
    createNode(this, config);

    this.config = migrate(config);

    const { entityConfigNode, serverConfigNode } = getConfigNodes(this);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const status = new Status({
        config: serverConfigNode.config,
        node: this,
    });
    const controllerDeps = createControllerDependencies(this, homeAssistant);
    const inputService = new InputService<UpdateConfigNodeProperties>({
        inputs,
        nodeConfig: this.config,
        schema: inputSchema,
    });

    // eslint-disable-next-line no-new
    new UpdateConfigController({
        inputService,
        integration: entityConfigNode.integration,
        node: this,
        status,
        ...controllerDeps,
    });
}
