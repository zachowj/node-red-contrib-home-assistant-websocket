import '../HaAlert/HaAlert.js';
import './HaDialog.js';

import { css, html, LitElement, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import { ICON_STYLES, renderIcon } from '../../utils/icons.js';

export interface UpgradeDialogNode {
    id: string;
    label: string;
    typeLabel: string;
    /** The flow the node is on. Without one there is nothing to reveal. */
    flowId?: string;
    /** What else upgrading does to the node, already translated */
    conversion?: string;
    /** A mark that it will have an upgrade notice, already translated */
    notice?: string;
}

export interface UpgradeDialogGroup {
    heading: string;
    nodes: UpgradeDialogNode[];
}

/** The texts of the dialog, already translated. */
export interface UpgradeDialogLabels {
    /** Each line is a paragraph */
    message: string;
    attention: string;
    warning: string;
    /** Heads the nodes on locked flows */
    locked: string;
    upgrade: string;
    cancel: string;
}

/**
 * The dialog that lists the outdated nodes and asks to upgrade them. Those of
 * `lockedGroups` are listed apart, as they won't be upgraded. Cancel and
 * Escape close it. On its events it stays open: the owner closes it.
 *
 * Tag: `<ha-ws-upgrade-dialog>`
 *
 * @fires upgrade-nodes - when the user agrees to upgrade
 * @fires reveal-node - `{id}` when a node on a flow is pressed
 * @fires dialog-close - after it closed
 */
export class HaUpgradeDialog extends LitElement {
    static override styles = [
        unsafeCSS(ICON_STYLES),
        css`
            .locked {
                margin-top: 12px;
                padding-top: 8px;
                border-top: 1px solid var(--nrwc-border-color, #ccc);
            }

            .locked p {
                display: flex;
                align-items: center;
                gap: 6px;
                margin: 0;
            }

            :host {
                display: contents;
            }

            p {
                margin: 0 0 10px;
            }

            .list {
                max-height: 300px;
                margin-bottom: 12px;
                overflow-y: auto;
            }

            h3 {
                margin: 8px 0 0;
                font-size: inherit;
                line-height: inherit;
            }

            ul {
                margin: 0;
                padding: 0;
                list-style: none;
            }

            li > * {
                box-sizing: border-box;
                display: flex;
                gap: 8px;
                width: 100%;
                padding: 0 8px;
            }

            button {
                margin: 0;
                border: 0;
                background: none;
                color: inherit;
                cursor: pointer;
                font: inherit;
                text-align: start;
            }

            button:hover {
                background: var(--nrwc-background-hover, #e6e6e6);
            }

            button:focus-visible {
                outline: 1px solid var(--nrwc-focus-ring-color, #5596e6);
                outline-offset: -1px;
            }

            .type {
                color: var(--nrwc-text-color-secondary, #888);
            }

            .notice,
            .conversion {
                margin-inline-start: auto;
                white-space: nowrap;
            }

            .notice {
                color: var(--nrwc-text-color-secondary, #888);
                font-style: italic;
            }

            .notice + .conversion {
                margin-inline-start: 0;
            }
        `,
    ];

    @property() heading = '';

    @property({ attribute: false }) labels?: UpgradeDialogLabels;

    @property({ attribute: false }) groups: UpgradeDialogGroup[] = [];

    /** Listed apart: they won't be upgraded */
    @property({ attribute: false }) lockedGroups: UpgradeDialogGroup[] = [];

    @property({ type: Boolean, reflect: true }) open = false;

    private _fire(type: string, detail?: { id: string }): void {
        this.dispatchEvent(
            new CustomEvent(type, { detail, bubbles: true, composed: true }),
        );
    }

    private _onAction(e: CustomEvent<{ action: string }>): void {
        e.stopPropagation();
        if (e.detail.action === 'cancel') this.open = false;
        else this._fire('upgrade-nodes');
    }

    private _renderNode(node: UpgradeDialogNode) {
        const content = html`<span>${node.label}</span>
            <span class="type">${node.typeLabel}</span>
            ${
                node.notice
                    ? html`<span class="notice">${node.notice}</span>`
                    : nothing
            }
            ${
                node.conversion
                    ? html`<span class="conversion">${node.conversion}</span>`
                    : nothing
            }`;
        return html`<li>
            ${
                node.flowId
                    ? html`<button
                          type="button"
                          @click=${() =>
                              this._fire('reveal-node', { id: node.id })}
                      >
                          ${content}
                      </button>`
                    : html`<div>${content}</div>`
            }
        </li>`;
    }

    private _renderGroups(groups: UpgradeDialogGroup[]) {
        return groups.map(
            ({ heading, nodes }) =>
                html`<h3>${heading}</h3>
                    <ul>
                        ${nodes.map((node) => this._renderNode(node))}
                    </ul>`,
        );
    }

    override render() {
        const { labels } = this;
        return html`<ha-ws-dialog
            .heading=${this.heading}
            .buttons=${[
                {
                    action: 'upgrade',
                    label: labels?.upgrade ?? '',
                    initialFocus: true,
                },
                { action: 'cancel', label: labels?.cancel ?? '' },
            ]}
            .open=${this.open}
            @dialog-action=${this._onAction}
            @dialog-close=${() => (this.open = false)}
        >
            ${labels?.message.split('\n').map((line) => html`<p>${line}</p>`)}
            <div class="list">
                ${this._renderGroups(this.groups)}
                ${
                    this.lockedGroups.length
                        ? html`<section class="locked">
                              <p>
                                  <span class="nrwc-icon" aria-hidden="true"
                                      >${renderIcon(FA_ICONS.lock)}</span
                                  >
                                  ${labels?.locked}
                              </p>
                              ${this._renderGroups(this.lockedGroups)}
                          </section>`
                        : nothing
                }
            </div>
            <ha-ws-alert>
                <strong>${labels?.attention}:</strong> ${labels?.warning}
            </ha-ws-alert>
        </ha-ws-dialog>`;
    }
}

defineElement('ha-ws-upgrade-dialog', HaUpgradeDialog);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-upgrade-dialog': HaUpgradeDialog;
    }
}
