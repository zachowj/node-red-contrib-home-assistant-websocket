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

const textRule: ValueRule<string> = {
    inputs,
    inputSchema,
    modeNotSupportedKey: 'ha-text.error.mode_not_supported',
    normalise(input, integration) {
        // Home Assistant can't set a text entity to null
        if (input === null) {
            throw new InputError(
                'ha-text.error.value_null',
                'home-assistant.status.validation_error',
            );
        }

        const text = input as string;
        const pattern = integration.getEntityHomeAssistantConfigValue(
            'pattern',
        ) as string;
        if (pattern && !new RegExp(pattern).test(text)) {
            throw new InputError(
                'home-assistant.error.pattern_not_matched',
                'home-assistant.status.error',
            );
        }

        return text;
    },
};

export default textRule;
