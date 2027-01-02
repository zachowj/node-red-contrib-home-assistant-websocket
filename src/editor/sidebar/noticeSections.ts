import type { UpgradeNotice } from '@ha-websocket/migrations';

import { NodeType } from '../../const';

// The notices the server adds for old message inputs
type InputNotice =
    | 'input-action-domain-service'
    | 'input-wait-until-comparison'
    | 'input-wait-until-entity';

type Notice = UpgradeNotice | InputNotice;

// The headings of docs/help/breaking-changes.md, as the docs site names them
const sections: Record<Exclude<Notice, 'conditions'>, string> = {
    'blank-entity': 'blank-repeated-and-invalid-entities',
    'client-events': 'events-all-client-events',
    'habool-rows': 'trigger-state-home-assistant-state-boolean',
    'input-action-domain-service': 'action-payload-domain-and-payload-service',
    'input-wait-until-comparison': 'wait-until-old-message-inputs',
    'input-wait-until-entity': 'wait-until-old-message-inputs',
    'pre1-for': 'events-state-for',
    // The state rules follow the label rules
    'state-rules': 'get-entities-label-rules',
};

// "conditions" has a section for each node type that can have it
const conditionSections: Partial<Record<NodeType, string>> = {
    [NodeType.CurrentState]: 'current-state-conditions',
    [NodeType.EventsState]: 'events-state-conditions',
    [NodeType.PollState]: 'poll-state-conditions',
    [NodeType.WaitUntil]: 'wait-until-conditions',
};

/** The Breaking Changes section about a notice, if one is known */
export function noticeSection(
    notice: string,
    nodeType: string | undefined,
): string | undefined {
    return notice === 'conditions'
        ? conditionSections[nodeType as NodeType]
        : sections[notice as keyof typeof sections];
}
