import InputError from '../../common/errors/InputError';
import {
    createValueInputs,
    createValueInputSchema,
} from '../../common/valueEntity/valueInputs';
import { ValueRule } from '../../common/valueEntity/ValueRule';
import { TypedInputTypes } from '../../const';

export const inputs = createValueInputs('text');

export const inputSchema = createValueInputSchema(TypedInputTypes.String);

const textRule: ValueRule<string> = {
    inputs,
    inputSchema,
    modeNotSupportedKey: 'ha-text.error.mode_not_supported',
    normalize(input, integration) {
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
