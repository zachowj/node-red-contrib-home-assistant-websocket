import { NodeMessage } from 'node-red';

import InputError from '../common/errors/InputError';
import { DataSource, ParsedMessage } from '../common/services/InputService';
import TypedInputService from '../common/services/TypedInputService';
import { parseAvailableValue } from './utils';

function formatAvailableValue(value: unknown): string {
    if (typeof value === 'string') {
        return value;
    }
    try {
        const encoded = JSON.stringify(value);
        return encoded === undefined ? String(value) : encoded;
    } catch {
        return String(value);
    }
}

/**
 * Resolve Available from config/message.
 * @param blocked the node's own Available setting, used instead of the
 * message's when input overrides are blocked
 * @returns `boolean` when a value was present and valid; `undefined` when
 * the typed-input path was missing (omit from the wire).
 * Throws when a value was present but not a clear boolean.
 */
export async function resolveAvailable(
    typedInputService: TypedInputService,
    parsedMessage: ParsedMessage,
    message: NodeMessage,
    blocked?: { available: string; availableType: string },
): Promise<boolean | undefined> {
    let available = parsedMessage.available?.value;
    let availableType = parsedMessage.availableType?.value;
    if (blocked) {
        available = blocked.available;
        availableType = blocked.availableType;
    } else if (parsedMessage.available?.source === DataSource.Message) {
        // A sent value is used as is, whatever type is sent with it
        availableType = 'str';
    }

    let raw: unknown;
    try {
        raw = await typedInputService.getValue(available, availableType, {
            message,
        });
    } catch (error) {
        // Node-RED throws for a `msg` property whose parent is unset
        if (availableType !== 'msg' || !(error instanceof TypeError)) {
            throw error;
        }
    }

    // Path/context missing — omit Available from this update
    if (raw === undefined) {
        return undefined;
    }

    const parsed = parseAvailableValue(raw);
    if (parsed === undefined) {
        throw new InputError(
            [
                'home-assistant.error.invalid_available',
                { value: formatAvailableValue(raw) },
            ],
            'home-assistant.status.invalid_input',
        );
    }
    return parsed;
}
