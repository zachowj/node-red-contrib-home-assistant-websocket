import {
    nodeAndConditionEntities,
    NodeCheck,
} from '../../common/services/IssueService/references';
import { CurrentStateNodeProperties } from '.';

export default function issueCheck(
    config: CurrentStateNodeProperties,
): NodeCheck {
    return {
        references: [
            nodeAndConditionEntities(config.entity_id, config.conditions),
        ],
    };
}
