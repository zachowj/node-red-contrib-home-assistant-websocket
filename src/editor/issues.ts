import '@ha-websocket/editor-components/components/HaIssueBadge/HaIssueBadge';

import type { HaIssueBadge } from '@ha-websocket/editor-components/components/HaIssueBadge/HaIssueBadge';
import type { NodeIssue } from '@ha-websocket/editor-components/components/HaSidebar/HaIssueList';
import { EditorRED } from 'node-red';

import { HomeAssistantEditorEvent } from './const';
import { i18n } from './i18n';

declare const RED: EditorRED;

export interface Issue {
    color: string;
    icon: string;
    nodeId: string;
    issues: NodeIssue[];
    notices: { id: string; message: string }[];
}

let issues: Issue[] = [];
let header: { item: HTMLLIElement; badge: HaIssueBadge } | undefined;

export function getIssues(): readonly Issue[] {
    return issues;
}

/** Adds the issue count to Node-RED's header, which is a list. */
function addToHeader() {
    const badge = document.createElement('ha-ws-issue-badge');
    badge.label = i18n('home-assistant.service.issue.tooltip_description');
    badge.addEventListener('issues-open', () => {
        RED.events.emit(HomeAssistantEditorEvent.OpenIssues);
    });

    const item = document.createElement('li');
    item.className = 'ha-notification';
    item.append(badge);
    document.querySelector('.red-ui-header-toolbar')?.prepend(item);
    return { item, badge };
}

export function updateIssues(_: unknown, newIssues: Issue[]) {
    issues = newIssues;
    RED.events.emit(HomeAssistantEditorEvent.IssuesUpdated);

    header ??= addToHeader();
    header.badge.count = issues.filter(
        (node) =>
            node.issues.some(({ hidden }) => !hidden) || node.notices.length,
    ).length;
    // The item has its own room in the header, also around a hidden badge
    header.item.hidden = header.badge.count === 0;
}
