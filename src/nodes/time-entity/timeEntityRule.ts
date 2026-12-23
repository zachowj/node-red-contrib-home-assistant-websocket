import Joi from 'joi';

import InputError from '../../common/errors/InputError';
import { NodeInputs } from '../../common/services/InputService';
import { ValueRule } from '../../common/valueEntity/ValueRule';
import { TypedInputTypes } from '../../const';

export const inputs: NodeInputs = {
    value: {
        messageProp: 'payload.value',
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
    value: Joi.string().required(),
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

/** "HH:mm:ss" or "HH:mm", hours with or without a leading zero */
const TIME_PATTERN = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/;

const timeEntityRule: ValueRule<string> = {
    inputs,
    inputSchema,
    modeNotSupportedKey: 'ha-time-entity.error.mode_not_supported',
    normalise(input) {
        if (typeof input !== 'string' || !TIME_PATTERN.test(input)) {
            throw new InputError(
                'ha-time-entity.error.invalid_format',
                'home-assistant.status.error',
            );
        }

        // Format as "HH:mm:ss"; seconds default to "00"
        const [hours, minutes, seconds] = input.split(':');

        return `${hours.padStart(2, '0')}:${minutes}:${seconds ?? '00'}`;
    },
};

export default timeEntityRule;
