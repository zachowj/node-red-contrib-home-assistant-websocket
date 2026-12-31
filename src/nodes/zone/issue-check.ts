import type { NodeCheck } from '../../common/services/IssueService/references';
import { ZoneNodeProperties } from '.';

export default function issueCheck(config: ZoneNodeProperties): NodeCheck {
    return {
        references: [
            { kind: 'entity', ids: config.entities },
            { kind: 'entity', ids: config.zones, role: 'zone' },
        ],
    };
}
