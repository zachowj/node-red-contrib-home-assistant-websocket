import type { NodeCheck } from '../../common/services/IssueService/references';
import { PollStateNodeProperties } from '.';

export default function issueCheck(config: PollStateNodeProperties): NodeCheck {
    return { references: [{ kind: 'entity', ids: config.entityId }] };
}
