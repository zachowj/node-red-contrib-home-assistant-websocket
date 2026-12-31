import type { NodeCheck } from '../../common/services/IssueService/references';
import { DeviceNodeProperties } from '.';

export default function issueCheck(config: DeviceNodeProperties): NodeCheck {
    return { references: [{ kind: 'device', ids: config.device }] };
}
