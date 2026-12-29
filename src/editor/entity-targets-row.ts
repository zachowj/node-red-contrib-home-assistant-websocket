import {
    cleanTargets,
    type HaTargetList,
    type Targets,
} from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';

import type { WatchedEntitiesConfig } from '../common/watchedEntities/types';
import { element } from './element';

const list = (id: string) => element<HaTargetList>(id);

/**
 * Fills a node editor's `<ha-ws-target-list>` of entities, substrings and
 * regexes, for `oneditprepare`.
 */
export function setEntityTargets(
    id: string,
    entities: WatchedEntitiesConfig | undefined,
): void {
    list(id).value = entities as unknown as Targets;
}

/** What a node saves of the list, without blanks or repeats, for `oneditsave`. */
export function getEntityTargets(id: string): WatchedEntitiesConfig {
    const { value, types } = list(id);
    return cleanTargets(value, types) as unknown as WatchedEntitiesConfig;
}
