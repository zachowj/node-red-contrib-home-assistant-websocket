import type { NodeCheck } from '../../common/services/IssueService/references';
import { WaitUntilNodeProperties } from '.';

export default function issueCheck(config: WaitUntilNodeProperties): NodeCheck {
    return { references: [{ kind: 'entity', ids: config.entities?.entity }] };
}
