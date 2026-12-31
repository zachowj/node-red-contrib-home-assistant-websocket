import {
    nodeAndConditionEntities,
    NodeCheck,
} from '../../common/services/IssueService/references';
import { PollStateNodeProperties } from '.';

export default function issueCheck(config: PollStateNodeProperties): NodeCheck {
    return {
        references: [
            nodeAndConditionEntities(config.entityId, config.conditions),
        ],
    };
}
