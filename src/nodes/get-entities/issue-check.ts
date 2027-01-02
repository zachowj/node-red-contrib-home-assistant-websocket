import {
    nodeAndConditionEntities,
    NodeCheck,
} from '../../common/services/IssueService/references';
import { GetEntitiesNodeProperties } from '.';

export default function issueCheck(
    config: GetEntitiesNodeProperties,
): NodeCheck {
    return {
        references: [
            // the node has no entity of its own
            nodeAndConditionEntities(undefined, config.conditions),
        ],
    };
}
