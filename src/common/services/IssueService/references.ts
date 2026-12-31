import { TAGS_ENTITY_PREFIX } from '../../../const';
import { RED } from '../../../globals';
import { HaEvent } from '../../../homeAssistant';
import HomeAssistant from '../../../homeAssistant/HomeAssistant';
import { HassStateChangedEvent } from '../../../types/home-assistant';
import { BaseNodeProperties } from '../../../types/nodes';
import { getConditionEntityIds } from '../../conditions/getConditionEntityIds';
import type { ConditionGroup } from '../../conditions/types';
import { IssueType } from './const';
import { findAction, getHomeAssistant, isDynamicValue } from './utils';

export type ReferenceKind =
    'entity' | 'device' | 'area' | 'floor' | 'label' | 'action' | 'tag';

/** What a node does with a reference, where that changes the message */
export type ReferenceRole = 'target' | 'zone';

/** Things of one kind that a node's config names */
export interface Reference {
    kind: ReferenceKind;
    ids: string | string[] | undefined;
    role?: ReferenceRole;
}

/** A node's own entities and those its Entity conditions name */
export function nodeAndConditionEntities(
    ids: string | string[] | undefined,
    conditions: ConditionGroup | undefined,
): Reference {
    return {
        kind: 'entity',
        // unmigrated configs can hold a string
        ids: [...[ids ?? []].flat(), ...getConditionEntityIds(conditions)],
    };
}

/** A problem that only the node itself can find */
export interface NodeIssue {
    type: IssueType;
    message: string;
    identity: string;
    /** Check the node again when Home Assistant's things of this kind change */
    recheckOn?: 'action';
}

export interface NodeCheck {
    references?: Reference[];
    issues?: NodeIssue[];
}

/** When to check a node again for an issue */
export interface Recheck {
    event: string;
    isRelevant?: (event?: HassStateChangedEvent) => boolean;
}

export interface FoundIssue {
    type: IssueType;
    message: string;
    identity: string;
    recheck?: Recheck;
}

interface Message {
    key: string;
    placeholder: string;
}

interface Kind {
    type: IssueType;
    exists: (ha: HomeAssistant, id: string) => boolean;
    message: Message;
    roleMessages?: Partial<Record<ReferenceRole, Message>>;
    recheck: (id: string) => Recheck;
}

const message = (name: string, placeholder: string): Message => ({
    key: `home-assistant.service.issue.${name}`,
    placeholder,
});

const kinds: Record<ReferenceKind, Kind> = {
    entity: {
        type: IssueType.StateId,
        exists: (ha, id) => !!ha.websocket.getState(id),
        message: message('entity_not_found', 'entity_id'),
        roleMessages: {
            target: message('target_entity_not_found', 'entity_id'),
            zone: message('zone_not_found', 'zone_id'),
        },
        recheck: (id) => ({
            event: `ha_events:state_changed:${id}`,
            isRelevant: (event) => event?.entity_id === id,
        }),
    },
    device: {
        type: IssueType.DeviceId,
        exists: (ha, id) => !!ha.websocket.getDevice(id),
        message: message('device_not_found', 'device_id'),
        roleMessages: {
            target: message('target_device_not_found', 'device_id'),
        },
        recheck: () => ({ event: HaEvent.DeviceRegistryUpdated }),
    },
    area: {
        type: IssueType.AreaId,
        exists: (ha, id) => !!ha.websocket.getArea(id),
        message: message('target_area_not_found', 'area_id'),
        recheck: () => ({ event: HaEvent.AreaRegistryUpdated }),
    },
    floor: {
        type: IssueType.FloorId,
        exists: (ha, id) => !!ha.websocket.getFloor(id),
        message: message('target_floor_not_found', 'floor_id'),
        recheck: () => ({ event: HaEvent.FloorRegistryUpdated }),
    },
    label: {
        type: IssueType.LabelId,
        exists: (ha, id) => !!ha.websocket.getLabel(id),
        message: message('target_label_not_found', 'label_id'),
        recheck: () => ({ event: HaEvent.LabelRegistryUpdated }),
    },
    action: {
        type: IssueType.InvalidAction,
        exists: (ha, id) => !!findAction(id, ha.websocket.getServices()),
        message: message('invalid_action', 'action'),
        recheck: () => ({ event: HaEvent.ServicesUpdated }),
    },
    tag: {
        type: IssueType.TagId,
        exists: (ha, id) =>
            Object.values(ha.websocket.getStates()).some(
                (state) =>
                    state.entity_id.startsWith(TAGS_ENTITY_PREFIX) &&
                    state.attributes.tag_id === id,
            ),
        message: message('tag_not_found', 'tag_id'),
        // only that tag, since `exists` reads every state
        recheck: (id) => ({
            event: 'ha_events:state_changed',
            isRelevant: (event) =>
                !!event?.entity_id.startsWith(TAGS_ENTITY_PREFIX) &&
                event.event.new_state?.attributes.tag_id === id,
        }),
    },
};

/** An issue for each thing a node names that Home Assistant doesn't have */
function referenceIssues(
    config: BaseNodeProperties,
    references: Reference[],
): FoundIssue[] {
    const ha = getHomeAssistant(config);
    if (!ha?.websocket.isStatesLoaded) return [];

    // One issue per kind of thing and id
    const issues = new Map<string, FoundIssue>();
    for (const { kind, ids, role } of references) {
        const definition = kinds[kind];
        for (const id of ids ? [ids].flat() : []) {
            const key = `${kind}:${id}`;
            // a blank names nothing, such as a condition with no entity yet
            if (
                !id ||
                issues.has(key) ||
                isDynamicValue(id) ||
                definition.exists(ha, id)
            ) {
                continue;
            }
            const { key: messageKey, placeholder } =
                (role && definition.roleMessages?.[role]) ?? definition.message;
            issues.set(key, {
                type: definition.type,
                message: RED._(messageKey, { [placeholder]: id }),
                identity: id,
                recheck: definition.recheck(id),
            });
        }
    }

    return [...issues.values()];
}

export function getCheckIssues(
    config: BaseNodeProperties,
    { references = [], issues = [] }: NodeCheck,
): FoundIssue[] {
    return [
        ...referenceIssues(config, references),
        ...issues.map(({ recheckOn, ...issue }) => ({
            ...issue,
            recheck: recheckOn && kinds[recheckOn].recheck(issue.identity),
        })),
    ];
}
