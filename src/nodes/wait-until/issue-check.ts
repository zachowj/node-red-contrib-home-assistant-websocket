import {
    nodeAndConditionEntities,
    NodeCheck,
} from '../../common/services/IssueService/references';
import { WaitUntilNodeProperties } from '.';

export default function issueCheck(config: WaitUntilNodeProperties): NodeCheck {
    return {
        references: [
            nodeAndConditionEntities(
                config.entities?.entity,
                config.conditions,
            ),
        ],
    };
}
