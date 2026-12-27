import '../HaAccordion/HaAccordion.js';
import './HaConfigList.js';
import './HaIssueList.js';

import { css, html, LitElement } from 'lit';
import { property, query } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import type { HaWsAccordionItem } from '../HaAccordion/HaAccordion.js';
import type { ConfigListItem } from './HaConfigList.js';
import type { IssueListItem, IssueListLabels } from './HaIssueList.js';

/** The texts of an `HaSidebarPanel`, already translated. */
export interface SidebarPanelLabels {
    servers: string;
    entities: string;
    devices: string;
    issues: string;
    /** Names the filter of the entity configs */
    entityType: string;
    /** What pressing a config's use count does */
    searchUsers: string;
    issueList: IssueListLabels;
}

/**
 * The content of the Home Assistant sidebar: sections, closed at first, that
 * list the config nodes and the nodes with issues. New data leaves the sections
 * as the user has them. It fills its parent and scrolls.
 *
 * Its lists' events, `config-*` and `issue-*`, bubble out of it.
 *
 * Tag: `<ha-ws-sidebar-panel>`
 */
export class HaSidebarPanel extends LitElement {
    // The sections look like those of Node-RED's palette (`RED.stack`)
    static override styles = css`
        :host {
            display: block;
            height: 100%;
            overflow-y: auto;
        }

        ha-ws-accordion-item {
            margin: 0;
            border: 0;
            border-bottom: 1px solid var(--nrwc-border-color-subtle, #ddd);
            border-radius: 0;
        }

        ha-ws-accordion-item::part(header) {
            gap: 6px;
            min-height: 0;
            padding: 3px 3px 3px 7px;
            background: var(--nrwc-section-header-background, #f3f3f3);
            color: var(--nrwc-section-header-color, #444);
            font-size: 0.9em;
            font-weight: bold;
            line-height: 20px;
        }

        ha-ws-accordion-item::part(header)::before {
            box-sizing: border-box;
        }

        ha-ws-accordion-item::part(panel) {
            padding: 0;
            border: 0;
        }
    `;

    @property({ attribute: false }) servers: readonly ConfigListItem[] = [];

    @property({ attribute: false }) entities: readonly ConfigListItem[] = [];

    @property({ attribute: false }) devices: readonly ConfigListItem[] = [];

    @property({ attribute: false }) issues: readonly IssueListItem[] = [];

    @property({ attribute: false }) labels?: SidebarPanelLabels;

    @query('#issues') private readonly _issues!: HaWsAccordionItem;

    /** Opens the section with the issues. */
    async openIssues(): Promise<void> {
        await this.updateComplete;
        this._issues.open = true;
    }

    private _renderConfigs(
        label: string | undefined,
        items: readonly ConfigListItem[],
    ) {
        return html`<ha-ws-accordion-item .label=${label ?? ''}>
            <ha-ws-config-list
                .items=${items}
                .filterLabel=${this.labels?.entityType ?? ''}
                .searchLabel=${this.labels?.searchUsers ?? ''}
            ></ha-ws-config-list>
        </ha-ws-accordion-item>`;
    }

    override render() {
        const { labels } = this;
        return html`<ha-ws-accordion multiple>
            ${this._renderConfigs(labels?.servers, this.servers)}
            ${this._renderConfigs(labels?.entities, this.entities)}
            ${this._renderConfigs(labels?.devices, this.devices)}
            <ha-ws-accordion-item id="issues" .label=${labels?.issues ?? ''}>
                <ha-ws-issue-list
                    .items=${this.issues}
                    .labels=${labels?.issueList}
                ></ha-ws-issue-list>
            </ha-ws-accordion-item>
        </ha-ws-accordion>`;
    }
}

defineElement('ha-ws-sidebar-panel', HaSidebarPanel);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-sidebar-panel': HaSidebarPanel;
    }
}
