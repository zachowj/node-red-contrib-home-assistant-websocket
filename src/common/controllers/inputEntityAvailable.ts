import { NodeMessage } from 'node-red';

import {
    COMPANION_MIN_VERSION_INPUT_ENTITY,
    TypedInputTypes,
} from '../../const';
import {
    assertCompanionSupportsAvailable,
    companionSupportsInputEntity,
    isDefaultAvailableConfig,
    resolveAvailable,
} from '../../helpers/entityAvailable';
import InputEntityIntegration from '../integration/InputEntityIntegration';
import { DataSource, ParsedMessage } from '../services/InputService';
import TypedInputService from '../services/TypedInputService';
import Status from '../status/Status';

/**
 * Resolve Available for a number, select, text or time Set node.
 *
 * A custom setting, or one from the message, needs companion 5.1.0. The
 * default (true) is left out for older companions.
 * @returns `undefined` when Available isn't sent
 */
export async function resolveInputEntityAvailable({
    companionVersion,
    config,
    message,
    parsedMessage,
    typedInputService,
}: {
    companionVersion: string;
    config: { available?: string; availableType?: string };
    message: NodeMessage;
    parsedMessage: ParsedMessage;
    typedInputService: TypedInputService;
}): Promise<boolean | undefined> {
    // Nodes saved before the setting existed use the default
    const usesCustomAvailable = !isDefaultAvailableConfig(
        config.available ?? 'true',
        config.availableType ?? TypedInputTypes.Boolean,
    );
    const availableOverridden =
        parsedMessage.available?.source === DataSource.Message ||
        parsedMessage.availableType?.source === DataSource.Message;
    if (usesCustomAvailable || availableOverridden) {
        assertCompanionSupportsAvailable(
            companionVersion,
            COMPANION_MIN_VERSION_INPUT_ENTITY,
        );
    }

    const available = await resolveAvailable(
        typedInputService,
        parsedMessage,
        message,
    );
    return companionSupportsInputEntity(companionVersion)
        ? available
        : undefined;
}

/**
 * For a message without a value: send Available on its own, or nothing when
 * it didn't resolve either.
 */
export async function sendAvailableOnly(
    integration: Pick<InputEntityIntegration, 'updateAvailable'> | undefined,
    status: Status,
    available: boolean | undefined,
): Promise<void> {
    if (available === undefined) {
        status.set({ fill: 'grey', shape: 'dot', text: '' });
        return;
    }

    await integration?.updateAvailable(available);
    if (available) {
        status.setSuccess();
    } else {
        status.setUnavailable();
    }
}
