import Joi from 'joi';

import InputError from '../../common/errors/InputError';
import { NodeInputs } from '../../common/services/InputService';
import { ValueRule } from '../../common/valueEntity/ValueRule';
import { TypedInputTypes } from '../../const';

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

const selectRule: ValueRule<string> = {
    inputs,
    inputSchema,
    modeNotSupportedKey: 'ha-select.error.mode_not_supported',
    normalise(input, integration) {
        const options =
            integration.getEntityHomeAssistantConfigValue('options');

        if (
            !Array.isArray(options) ||
            typeof input !== 'string' ||
            !options.includes(input)
        ) {
            throw new InputError(
                'ha-select.error.invalid_value',
                'home-assistant.status.error',
            );
        }

        return input;
    },
};

export default selectRule;
