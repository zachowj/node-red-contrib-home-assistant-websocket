import Joi from 'joi';

import InputError from '../../common/errors/InputError';
import {
    createValueInputs,
    createValueInputSchema,
} from '../../common/valueEntity/valueInputs';
import { ValueRule } from '../../common/valueEntity/ValueRule';
import { TypedInputTypes } from '../../const';

export const inputs = createValueInputs('value');

export const inputSchema = createValueInputSchema(
    TypedInputTypes.String,
    Joi.string(),
);

/** "HH:mm:ss" or "HH:mm", hours with or without a leading zero */
const TIME_PATTERN = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/;

const timeEntityRule: ValueRule<string> = {
    inputs,
    inputSchema,
    modeNotSupportedKey: 'ha-time-entity.error.mode_not_supported',
    normalize(input) {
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
