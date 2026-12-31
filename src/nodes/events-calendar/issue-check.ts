import type { NodeCheck } from '../../common/services/IssueService/references';
import { EventsCalendarNodeProperties } from '.';

export default function issueCheck(
    config: EventsCalendarNodeProperties,
): NodeCheck {
    return { references: [{ kind: 'entity', ids: config.entityId }] };
}
