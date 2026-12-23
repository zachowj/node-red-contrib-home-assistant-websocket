import InputError from '../../common/errors/InputError';
import {
    createValueInputs,
    createValueInputSchema,
} from '../../common/valueEntity/valueInputs';
import { ValueRule } from '../../common/valueEntity/ValueRule';
import { TypedInputTypes } from '../../const';

export const inputs = createValueInputs('text');

export const inputSchema = createValueInputSchema(TypedInputTypes.String);

const selectRule: ValueRule<string> = {
    inputs,
    inputSchema,
    modeNotSupportedKey: 'ha-select.error.mode_not_supported',
    normalize(input, integration) {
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
