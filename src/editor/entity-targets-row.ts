import {
    cleanTargets,
    type HaTargetList,
    type Targets,
    type TargetType,
} from '@ha-websocket/editor-components/components/HaTargetList/HaTargetList';

import { IdSelectorType } from '../common/const';
import type { WatchedEntitiesConfig } from '../common/watchedEntities/types';
import { element } from './element';
import { i18n } from './i18n';

const list = (id: string) => element<HaTargetList>(id);

/** Changes which server a node editor's entity `<ha-ws-target-list>` offers. */
export function setEntityTargetsServer(id: string, serverId: string): void {
    list(id).serverId = serverId;
}

/**
 * Fills a node editor's `<ha-ws-target-list>` of entities, substrings and
 * regexes, for `oneditprepare`.
 */
export function setEntityTargets(
    id: string,
    entities: WatchedEntitiesConfig | undefined,
    serverId: string,
): void {
    const types: TargetType[] = [
        IdSelectorType.Entity,
        IdSelectorType.Substring,
        IdSelectorType.Regex,
    ];
    setEntityTargetsServer(id, serverId);
    list(id).label = i18n('server-state-changed.label.entities');
    list(id).types = types;
    list(id).value = entities as unknown as Targets;
}

/** What a node saves of the list, without blanks or repeats, for `oneditsave`. */
export function getEntityTargets(id: string): WatchedEntitiesConfig {
    const { value, types } = list(id);
    return cleanTargets(value, types) as unknown as WatchedEntitiesConfig;
}
