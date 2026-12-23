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
    value: Joi.alternatives().try(Joi.string(), Joi.number()).required(),
    valueType: Joi.string()
        .valid(
            TypedInputTypes.Message,
            TypedInputTypes.Flow,
            TypedInputTypes.Global,
            TypedInputTypes.JSONata,
            TypedInputTypes.Number,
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

function getLimit(
    integration: Parameters<ValueRule<number>['normalise']>[1],
    key: string,
): number | undefined {
    const raw = integration.getEntityHomeAssistantConfigValue(key);
    if (raw === undefined || raw === '') {
        return undefined;
    }
    const limit = Number(raw);
    return Number.isFinite(limit) ? limit : undefined;
}

const numberRule: ValueRule<number> = {
    inputs,
    inputSchema,
    modeNotSupportedKey: 'ha-number.error.mode_not_supported',
    normalise(input, integration) {
        if (typeof input !== 'number' || !Number.isFinite(input)) {
            throw new InputError(
                'ha-number.error.value_not_number',
                'home-assistant.status.error',
            );
        }

        let value = input;
        // keep the number in range if min/max is set in the entity config
        const min = getLimit(integration, 'min_value');
        const max = getLimit(integration, 'max_value');
        if (min !== undefined && value < min) {
            value = min;
        }
        if (max !== undefined && value > max) {
            value = max;
        }

        return value;
    },
};

export default numberRule;
