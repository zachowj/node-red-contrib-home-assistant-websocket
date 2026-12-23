import InputError from '../../common/errors/InputError';
import {
    createValueInputs,
    createValueInputSchema,
} from '../../common/valueEntity/valueInputs';
import {
    ValueIntegration,
    ValueRule,
} from '../../common/valueEntity/ValueRule';
import { TypedInputTypes } from '../../const';

export const inputs = createValueInputs('value');

export const inputSchema = createValueInputSchema(TypedInputTypes.Number);

function getLimit(
    integration: ValueIntegration,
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
    normalize(input, integration) {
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
