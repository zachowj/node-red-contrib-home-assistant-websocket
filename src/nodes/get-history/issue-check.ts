import type { NodeCheck } from '../../common/services/IssueService/references';
import { GetHistoryNodeProperties } from '.';

export default function issueCheck(
    config: GetHistoryNodeProperties,
): NodeCheck {
    // A substring or regex names no one entity
    if (config.entityIdType !== 'equals') return {};

    return { references: [{ kind: 'entity', ids: config.entityId }] };
}
