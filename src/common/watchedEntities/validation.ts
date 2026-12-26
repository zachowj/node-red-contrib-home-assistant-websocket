import { BaseNode } from '../../types/nodes';
import ConfigError from '../errors/ConfigError';
import EventsStatus from '../status/EventStatus';
import { StatusColor, StatusShape } from '../status/Status';
import type { WatchedEntitiesConfig } from './types';
import WatchedEntities from './WatchedEntities';

const invalidRegexError = (regex: string) =>
    new ConfigError(['home-assistant.error.invalid_regex', { regex }]);

// Builds a node's watched entities. With no valid entry it shows an error
// status and throws, so the node doesn't start
export function requireWatchedEntities(
    node: BaseNode,
    config: WatchedEntitiesConfig,
    entityRequiredKey: string,
): WatchedEntities {
    const entities = new WatchedEntities(config);
    if (!entities.isEmpty) return entities;

    const error =
        entities.invalidRegexes.length > 0
            ? invalidRegexError(entities.invalidRegexes.join(', '))
            : new ConfigError(entityRequiredKey);
    node.status({
        fill: StatusColor.Red,
        shape: StatusShape.Ring,
        text: error.statusMessage,
    });
    throw error;
}

// For a node that starts with its other entries
export function reportInvalidRegexes(
    node: BaseNode,
    { invalidRegexes }: WatchedEntities,
    status: EventsStatus,
): void {
    if (invalidRegexes.length === 0) return;

    invalidRegexes.forEach((regex) => node.error(invalidRegexError(regex)));
    status.setConfigError();
}
