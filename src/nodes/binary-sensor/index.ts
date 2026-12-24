import Joi from 'joi';

import {
    SensorBaseNode,
    SensorBaseNodeProperties,
} from '../../common/controllers/SensorBaseController';
import { NodeInputs } from '../../common/services/InputService';
import { createValueEntityNode } from '../../common/valueEntity/createValueEntityNode';
import { TypedInputTypes } from '../../const';
import BinarySensorController from './BinarySensorController';

export type BinarySensorNodeProperties = SensorBaseNodeProperties;

export interface BinarySensorNode extends SensorBaseNode {
    config: BinarySensorNodeProperties;
}

export const inputs: NodeInputs = {
    state: {
        messageProp: 'payload.state',
        configProp: 'state',
        default: 'payload',
    },
    stateType: {
        messageProp: 'payload.stateType',
        configProp: 'stateType',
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
    attributes: {
        messageProp: 'payload.attributes',
        configProp: 'attributes',
        default: [],
    },
};

export const inputSchema: Joi.ObjectSchema = Joi.object({
    state: Joi.alternatives()
        .try(Joi.string(), Joi.boolean(), Joi.number())
        .optional(),
    stateType: Joi.string()
        .valid(
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
            TypedInputTypes.JSONata,
            TypedInputTypes.String,
            TypedInputTypes.Number,
            TypedInputTypes.Boolean,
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
    attributes: Joi.alternatives().try(
        // schema for config attributes
        Joi.array().items(
            Joi.object({
                property: Joi.string().required(),
                value: Joi.any().required(),
                valueType: Joi.string()
                    .valid(
                        TypedInputTypes.Message,
                        TypedInputTypes.Flow,
                        TypedInputTypes.Global,
                        TypedInputTypes.JSONata,
                        TypedInputTypes.String,
                        TypedInputTypes.Number,
                        TypedInputTypes.Boolean,
                        TypedInputTypes.Date,
                    )
                    .required(),
            }),
        ),
        // schema for message attributes
        Joi.object().pattern(/.*/, [
            Joi.string(),
            Joi.number(),
            Joi.boolean(),
            Joi.object(),
            Joi.array(),
        ]),
    ),
});

export default createValueEntityNode<
    BinarySensorNode,
    BinarySensorNodeProperties
>({
    inputs,
    inputSchema,
    createController: (options) => new BinarySensorController(options),
});
