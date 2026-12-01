import { NodeMessage } from 'node-red';

import InputError from '../common/errors/InputError';
import { DataSource, ParsedMessage } from '../common/services/InputService';
import TypedInputService from '../common/services/TypedInputService';
import {
    COMPANION_MIN_VERSION_INPUT_ENTITY,
    COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
    TypedInputTypes,
} from '../const';
import { companionVersionAtLeast } from './companionVersion';
import { parseAvailableValue } from './utils';

/** Default Available config (migration / new nodes): always send available true with state. */
export function isDefaultAvailableConfig(
    available: string,
    availableType: string,
): boolean {
    return availableType === TypedInputTypes.Boolean && available === 'true';
}

export function companionSupportsSensorEntityAvailable(
    version: string,
): boolean {
    return companionVersionAtLeast(
        version,
        COMPANION_MIN_VERSION_SENSOR_ENTITY_AVAILABLE,
    );
}

export function companionSupportsInputEntity(version: string): boolean {
    return companionVersionAtLeast(version, COMPANION_MIN_VERSION_INPUT_ENTITY);
}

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
 * Throw when the companion is older than `minVersion`, the first that
 * accepts `available` for the entity type.
 */
export function assertCompanionSupportsAvailable(
    version: string,
    minVersion: string,
): void {
    if (companionVersionAtLeast(version, minVersion)) {
        return;
    }
    throw new InputError(
        [
            'home-assistant.error.companion_version_required',
            {
                min_version: minVersion,
                version,
            },
        ],
        'home-assistant.status.companion_version',
    );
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
    } else if (
        parsedMessage.available?.source === DataSource.Message &&
        availableType !== 'message'
    ) {
        // Message already carries the raw value; pass through like state
        availableType = 'str';
    }

    const raw = await typedInputService.getValue(available, availableType, {
        message,
    });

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
