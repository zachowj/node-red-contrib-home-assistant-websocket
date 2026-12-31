import { IssueType } from '../../common/services/IssueService/const';
import type {
    NodeCheck,
    NodeIssue,
} from '../../common/services/IssueService/references';
import {
    findAction,
    getHomeAssistant,
} from '../../common/services/IssueService/utils';
import { RED } from '../../globals';
import { ActionFieldEntry, ActionNodeProperties } from '.';
import { FIXED_VALUE } from './shared';

function hasEntityIdActionField(
    actionFields: Record<string, ActionFieldEntry> | undefined,
): boolean {
    const entry = actionFields?.entity_id;
    if (!entry) return false;
    if (entry.type === FIXED_VALUE) return Boolean(entry.value);
    return String(entry.value ?? '').trim().length > 0;
}

// Home Assistant turns an entity_id target into a list, which an action that
// takes it as a field may reject
function entityIdTargetIssues(config: ActionNodeProperties): NodeIssue[] {
    // unmigrated configs hold a string, which is not reported
    if (!config.action || !Array.isArray(config.entityId)) return [];
    if (!config.entityId.length) return [];

    const services = getHomeAssistant(config)?.websocket.getServices();
    const service = services && findAction(config.action, services);
    if (service?.fields?.entity_id === undefined) return [];

    let data: Record<string, unknown>;
    try {
        data = JSON.parse(config.data || '{}');
    } catch (e) {
        // if data is not valid JSON we can't check if entity_id is in data
        return [];
    }
    if (data?.entity_id || hasEntityIdActionField(config.actionFields)) {
        return [];
    }

    const ids = config.entityId.join(', ');
    return [
        {
            type: IssueType.EntityId,
            message: RED._(
                'home-assistant.service.issue.entity_id_target_data',
                { entity_id: ids },
            ),
            identity: ids,
            recheckOn: 'action',
        },
    ];
}

export default function issueCheck(config: ActionNodeProperties): NodeCheck {
    // `all` names every entity
    // https://www.home-assistant.io/docs/scripts/perform-actions/#the-basics
    // unmigrated configs hold a string
    const entityIds = [config.entityId || []]
        .flat()
        .filter((id) => id !== 'all');

    return {
        references: [
            { kind: 'action', ids: config.action },
            { kind: 'entity', ids: entityIds, role: 'target' },
            { kind: 'device', ids: config.deviceId, role: 'target' },
            { kind: 'area', ids: config.areaId, role: 'target' },
            { kind: 'floor', ids: config.floorId, role: 'target' },
            { kind: 'label', ids: config.labelId, role: 'target' },
        ],
        issues: entityIdTargetIssues(config),
    };
}
