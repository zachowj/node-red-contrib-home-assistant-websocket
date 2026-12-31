import type { NodeCheck } from '../../common/services/IssueService/references';
import { CurrentStateNodeProperties } from '.';

export default function issueCheck(
    config: CurrentStateNodeProperties,
): NodeCheck {
    return { references: [{ kind: 'entity', ids: config.entity_id }] };
}
