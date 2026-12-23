import Joi from 'joi';

import { TypedInputTypes } from '../../const';
import { NodeInputs } from '../services/InputService';

/**
 * The `inputs` of a value entity node. `valueProp` is the `msg.payload`
 * property that overrides the node's value.
 */
export function createValueInputs(valueProp: string): NodeInputs {
    return {
        value: {
            messageProp: `payload.${valueProp}`,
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
}

/**
 * The input schema of a value entity node. `valueType` is the node's own
 * typed-input type, next to the ones every node allows.
 */
export function createValueInputSchema(
    valueType: TypedInputTypes,
    value: Joi.Schema = Joi.alternatives().try(Joi.string(), Joi.number()),
): Joi.ObjectSchema {
    return Joi.object({
        value: value.required(),
        valueType: Joi.string()
            .valid(
                TypedInputTypes.Message,
                TypedInputTypes.Flow,
                TypedInputTypes.Global,
                TypedInputTypes.JSONata,
                valueType,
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
}
