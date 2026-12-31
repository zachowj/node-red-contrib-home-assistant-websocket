import { css, html, LitElement, nothing, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import { ICON_STYLES, renderIcon } from '../../utils/icons.js';
import { dialogButtonStyles } from '../HaDialog/dialog-button-styles.js';

const BREAKING_CHANGES_URL =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/help/breaking-changes.html';

/** One of a node's issues */
export interface NodeIssue {
    type: string;
    message: string;
    /** Whether the user hid it */
    hidden: boolean;
}

/** A node with issues or upgrade notices */
export interface IssueListItem {
    /** The node's id */
    id: string;
    name: string;
    issues: readonly NodeIssue[];
    /** Upgrade notices, each dismissed on its own */
    notices?: readonly { id: string; message: string }[];
    /** Whether the node is gone, so it can't be edited or found */
    missing: boolean;
    /** Whether the node's flow is locked, so it can't be edited */
    locked?: boolean;
    color?: string;
    /** The node's icon: an image, or a character of the page's Font Awesome */
    icon?: { url: string } | { character: string };
}

/** Whether all the node's issues are hidden. A node without any isn't. */
const isHidden = ({ issues }: IssueListItem) =>
    issues.length > 0 && issues.every(({ hidden }) => hidden);

/** A node's issues of one type, which are hidden or shown together */
interface IssueGroup {
    type: string;
    hidden: boolean;
    messages: string[];
}

/** The groups, in the order their types first appear */
const byType = (issues: readonly NodeIssue[]) => {
    const groups = new Map<string, IssueGroup>();
    for (const { type, message, hidden } of issues) {
        const group = groups.get(type) ?? { type, hidden, messages: [] };
        group.messages.push(message);
        groups.set(type, group);
    }
    return [...groups.values()];
};

/** The texts of an `HaIssueList`, already translated. */
export interface IssueListLabels {
    empty: string;
    showHidden: string;
    edit: string;
    find: string;
    hide: string;
    show: string;
    dismiss: string;
    /** The link of an upgrade notice */
    readMore: string;
}

/**
 * Nodes with their issues and upgrade notices, in the order given. A node's
 * issues of the same type are listed together, with one button to hide or show
 * them. A node whose issues are all hidden is greyed. A checkbox, ticked at
 * first, shows the hidden issues too. It keeps its state when `items` changes. Hiding
 * covers a node's issues, not its notices. A missing node's issues can only be
 * hidden or shown, and its notices dismissed. A locked one has no edit button.
 *
 * Tag: `<ha-ws-issue-list>`
 *
 * @fires issue-edit - `{id}` to edit the node
 * @fires issue-find - `{id}` to find the node in the workspace
 * @fires issue-toggle - `{id, type, hide}` to hide the node's issues of a
 *     type or show them again. The list changes only once `items` does.
 * @fires issue-dismiss - `{id, notice}` to dismiss an upgrade notice. The list
 *     changes only once `items` does.
 */
export class HaIssueList extends LitElement {
    static override styles = [
        unsafeCSS(ICON_STYLES),
        css`
            :host {
                display: block;
                color: var(--nrwc-text-color, #555);
                font-family: var(
                    --nrwc-font-family,
                    'Helvetica Neue',
                    Arial,
                    Helvetica,
                    sans-serif
                );
                font-size: var(--nrwc-font-size, 14px);
                line-height: 20px;
            }

            label {
                display: flex;
                align-items: center;
                gap: 5px;
                width: fit-content;
                padding: 5px 5px 10px;
                cursor: pointer;
            }

            input {
                margin: 0;
                cursor: pointer;
            }

            ul,
            p {
                margin: 0;
                padding: 0;
                list-style: none;
            }

            .row {
                display: flex;
                align-items: center;
                gap: 5px;
                margin: 0 5px;
                padding: 5px;
                background: var(--nrwc-node-background, #41bdf5);
                color: var(--nrwc-node-label-color, #333);
            }

            .hidden .row {
                background: var(--nrwc-list-item-background-disabled, #f0f0f0);
                color: var(--nrwc-text-color-secondary, #888);
            }

            .group {
                display: flex;
                align-items: flex-end;
                gap: 5px;
                margin: 1px 5px 0;
                padding: 0 5px;
            }

            .group.hidden {
                background: var(--nrwc-list-item-background-disabled, #f0f0f0);
            }

            .group.hidden .messages {
                opacity: 0.6;
            }

            .group .messages {
                flex: 1;
                min-width: 0;
                margin: 0 0 0 15px;
            }

            .group button {
                margin-bottom: 3px;
            }

            .icon {
                flex: none;
                width: 20px;
                height: 20px;
                background: center / cover no-repeat;
                color: var(--nrwc-node-icon-color, #fff);
                font: 18px/20px FontAwesome;
                text-align: center;
            }

            .name {
                flex: 1;
                min-width: 0;
                overflow: hidden;
                font-size: 0.9em;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .messages a {
                margin-inline-start: 4px;
                color: var(--nrwc-link-color, #0b7fc4);
            }

            .notice button {
                display: inline-flex;
                width: 18px;
                height: 16px;
                margin-inline-start: 6px;
                vertical-align: middle;
            }

            button {
                display: flex;
                flex: none;
                align-items: center;
                justify-content: center;
                width: 24px;
                height: 20px;
                padding: 0;
            }

            button .nrwc-icon,
            button .nrwc-icon svg {
                width: 10px;
                height: 10px;
            }

            button:focus-visible {
                outline: 1px solid var(--nrwc-dialog-button-focus-ring, #5596e6);
                outline-offset: 1px;
            }

            .messages {
                margin: 0 5px 0 20px;
                padding: 3px 0;
                color: var(--nrwc-text-color-secondary, #888);
                font-size: 12px;
                list-style: disc;
                overflow-wrap: anywhere;
            }
        `,
        dialogButtonStyles,
    ];

    @property({ attribute: false }) items: readonly IssueListItem[] = [];

    @property({ attribute: false }) labels?: IssueListLabels;

    @state() private _showHidden = true;

    private _button(
        icon: keyof typeof FA_ICONS,
        label: string | undefined,
        item: IssueListItem,
        event: string,
        detail: { type?: string; hide?: boolean } = {},
        subject = item.name,
    ) {
        return html`<button
            type="button"
            title=${label ?? ''}
            aria-label="${label ?? ''}: ${subject}"
            ?disabled=${item.missing && event !== 'issue-toggle'}
            @click=${() =>
                this.dispatchEvent(
                    new CustomEvent(event, {
                        detail: { id: item.id, ...detail },
                        bubbles: true,
                        composed: true,
                    }),
                )}
        >
            ${renderIcon(FA_ICONS[icon])}
        </button>`;
    }

    private _renderNotice(
        item: IssueListItem,
        { id, message }: { id: string; message: string },
    ) {
        const { labels } = this;
        return html`<li class="notice">
            ${message}
            <a href=${BREAKING_CHANGES_URL} target="_blank" rel="noopener"
                >${labels?.readMore}</a
            >
            <button
                type="button"
                title=${labels?.dismiss ?? ''}
                aria-label="${labels?.dismiss ?? ''}: ${item.name}"
                @click=${() =>
                    this.dispatchEvent(
                        new CustomEvent('issue-dismiss', {
                            detail: { id: item.id, notice: id },
                            bubbles: true,
                            composed: true,
                        }),
                    )}
            >
                ${renderIcon(FA_ICONS.times)}
            </button>
        </li>`;
    }

    private _renderIcon({ icon }: IssueListItem) {
        if (icon && 'character' in icon) {
            return html`<span class="icon" aria-hidden="true"
                >${icon.character}</span
            >`;
        }
        const backgroundImage = icon && `url("${encodeURI(icon.url)}")`;
        return html`<span
            class="icon"
            style=${styleMap({ backgroundImage })}
        ></span>`;
    }

    private _renderGroup(
        item: IssueListItem,
        { type, hidden, messages }: IssueGroup,
    ) {
        const { labels } = this;
        return html`<div class=${classMap({ group: true, hidden })}>
            <ul class="messages">
                ${messages.map((message) => html`<li>${message}</li>`)}
            </ul>
            ${this._button(
                hidden ? 'eyeSlash' : 'eye',
                hidden ? labels?.show : labels?.hide,
                item,
                'issue-toggle',
                { type, hide: !hidden },
                `${item.name}, ${messages[0]}`,
            )}
        </div>`;
    }

    private _renderItem(item: IssueListItem) {
        const { labels } = this;
        const { issues, notices = [] } = item;
        const greyed = isHidden(item) && !notices.length;
        const groups = byType(issues).filter(
            ({ hidden }) => this._showHidden || !hidden,
        );
        return html`<li class=${classMap({ hidden: greyed })}>
            <div
                class="row"
                style=${styleMap({
                    backgroundColor: greyed ? undefined : item.color,
                })}
            >
                ${this._renderIcon(item)}
                <span class="name" title=${item.name}>${item.name}</span>
                ${
                    item.locked
                        ? nothing
                        : this._button(
                              'pencil',
                              labels?.edit,
                              item,
                              'issue-edit',
                          )
                }
                ${this._button('search', labels?.find, item, 'issue-find')}
            </div>
            ${repeat(
                groups,
                ({ type }) => type,
                (group) => this._renderGroup(item, group),
            )}
            ${
                notices.length
                    ? html`<ul class="messages">
                          ${notices.map((notice) =>
                              this._renderNotice(item, notice),
                          )}
                      </ul>`
                    : nothing
            }
        </li>`;
    }

    override render() {
        const items = this._showHidden
            ? this.items
            : this.items.filter(
                  (item) => !isHidden(item) || item.notices?.length,
              );
        return html`<label>
                <input
                    type="checkbox"
                    .checked=${this._showHidden}
                    @change=${(e: Event) => {
                        this._showHidden = (
                            e.target as HTMLInputElement
                        ).checked;
                    }}
                />${this.labels?.showHidden}</label
            >
            ${this.items.length === 0 ? html`<p>${this.labels?.empty}</p>` : nothing}
            <ul>
                ${repeat(
                    items,
                    ({ id }) => id,
                    (item) => this._renderItem(item),
                )}
            </ul>`;
    }
}

defineElement('ha-ws-issue-list', HaIssueList);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-issue-list': HaIssueList;
    }
}
