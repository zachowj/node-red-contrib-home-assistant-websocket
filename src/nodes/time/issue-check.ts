import type { NodeCheck } from '../../common/services/IssueService/references';
import { TimeNodeProperties } from '.';

export default function issueCheck(config: TimeNodeProperties): NodeCheck {
    return { references: [{ kind: 'entity', ids: config.entityId }] };
}
