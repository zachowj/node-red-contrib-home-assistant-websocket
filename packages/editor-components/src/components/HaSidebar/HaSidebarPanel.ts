import './HaIssueList.js';
import './HaServerStatusList.js';

import { css, html, LitElement } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import type { IssueListItem, IssueListLabels } from './HaIssueList.js';
import type {
    ServerStatusItem,
    ServerStatusLabels,
} from './HaServerStatusList.js';

/** The texts of an `HaSidebarPanel`, already translated. */
export interface SidebarPanelLabels {
    servers: ServerStatusLabels;
    issueList: IssueListLabels;
}

/**
 * The content of the Home Assistant sidebar: the status of each server and,
 * under it, the nodes with issues. It fills its parent and scrolls.
 *
 * Its lists' events, `config-edit` and `issue-*`, bubble out of it.
 *
 * Tag: `<ha-ws-sidebar-panel>`
 */
export class HaSidebarPanel extends LitElement {
    static override styles = css`
        :host {
            display: block;
            height: 100%;
            overflow-y: auto;
        }

        ha-ws-server-status-list {
            border-bottom: 1px solid var(--nrwc-border-color, #ccc);
        }
    `;

    @property({ attribute: false }) servers: readonly ServerStatusItem[] = [];

    @property({ attribute: false }) issues: readonly IssueListItem[] = [];

    @property({ attribute: false }) labels?: SidebarPanelLabels;

    override render() {
        return html`<ha-ws-server-status-list
                .items=${this.servers}
                .labels=${this.labels?.servers}
            ></ha-ws-server-status-list>
            <ha-ws-issue-list
                .items=${this.issues}
                .labels=${this.labels?.issueList}
            ></ha-ws-issue-list>`;
    }
}

defineElement('ha-ws-sidebar-panel', HaSidebarPanel);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-sidebar-panel': HaSidebarPanel;
    }
}
