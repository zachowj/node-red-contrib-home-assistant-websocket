import {
    nodeAndConditionEntities,
    NodeCheck,
} from '../../common/services/IssueService/references';
import { EventsStateNodeProperties } from '.';

export default function issueCheck(
    config: EventsStateNodeProperties,
): NodeCheck {
    return {
        references: [
            nodeAndConditionEntities(
                config.entities?.entity,
                config.conditions,
            ),
        ],
    };
}
