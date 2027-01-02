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
    /** The heading the node is listed under; none without one */
    flow?: { id: string; name: string };
    issues: readonly NodeIssue[];
    /** Upgrade notices, each dismissed on its own */
    notices?: readonly {
        id: string;
        message: string;
        /** The anchor of the Breaking Changes section about it */
        section?: string;
    }[];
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

/** The items with each key, in the order the keys first appear */
const groupBy = <T, K>(items: readonly T[], key: (item: T) => K) => {
    const groups = new Map<K, T[]>();
    for (const item of items) {
        const id = key(item);
        const group = groups.get(id) ?? [];
        group.push(item);
        groups.set(id, group);
    }
    return [...groups.values()];
};

/** The groups, in the order their types first appear */
const byType = (issues: readonly NodeIssue[]): IssueGroup[] =>
    groupBy(issues, ({ type }) => type).map((group) => ({
        type: group[0].type,
        hidden: group[0].hidden,
        messages: group.map(({ message }) => message),
    }));

/** The items of each flow, in the order the flows first appear */
const byFlow = (items: readonly IssueListItem[]) =>
    groupBy(items, ({ flow }) => flow?.id).map((group) => ({
        flow: group[0].flow,
        items: group,
    }));

/** The texts of an `HaIssueList`, already translated. */
export interface IssueListLabels {
    /** The list's heading */
    title: string;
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
 * Nodes with their issues and upgrade notices, under a heading per flow. Flows
 * and their nodes are in the order given. A node's
 * issues of the same type are listed together, with one button to hide or show
 * them. A node whose issues are all hidden is greyed. While something is
 * hidden, a checkbox, unticked at first, offers to show it too. It keeps its
 * state when `items` changes. Hiding
 * covers a node's issues, not its notices. Pressing a node's name finds it. A
 * missing node's issues can only be hidden or shown, and its notices dismissed. A locked one has no edit button.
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

            /* A band, to tell it from the flow names under it */
            .header {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                justify-content: space-between;
                gap: 0 10px;
                padding: 5px 10px;
                border-bottom: 1px solid var(--nrwc-border-color, #ccc);
                background: var(--nrwc-section-header-background, #f3f3f3);
                color: var(--nrwc-section-header-color, #444);
            }

            h2 {
                margin: 0;
                font-size: 14px;
                font-weight: bold;
            }

            label {
                display: flex;
                align-items: center;
                gap: 5px;
                margin: 0 0 0 auto;
                font-size: 12px;
                cursor: pointer;
            }

            input {
                margin: 0;
                cursor: pointer;
            }

            h3 {
                margin: 0;
                padding: 8px 10px 3px;
                font-size: 12px;
                font-weight: bold;
                overflow-wrap: anywhere;
            }

            ul,
            p {
                margin: 0;
                padding: 0;
                list-style: none;
            }

            p {
                padding: 12px 10px;
                color: var(--nrwc-text-color-secondary, #888);
                font-size: 12px;
                text-align: center;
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
                align-items: flex-start;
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
                margin-top: 3px;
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

            /* A button that reads as the row's text */
            .row .name {
                display: block;
                flex: 1;
                width: auto;
                min-width: 0;
                overflow: hidden;
                border: 0;
                background: none;
                color: inherit;
                font: inherit;
                font-size: 0.9em;
                text-align: start;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .row .name:not(:disabled):hover {
                text-decoration: underline;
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

    @state() private _showHidden = false;

    private _fire(event: string, detail: object) {
        this.dispatchEvent(
            new CustomEvent(event, { detail, bubbles: true, composed: true }),
        );
    }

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
            @click=${() => this._fire(event, { id: item.id, ...detail })}
        >
            ${renderIcon(FA_ICONS[icon])}
        </button>`;
    }

    private _renderNotice(
        item: IssueListItem,
        { id, message, section }: NonNullable<IssueListItem['notices']>[number],
    ) {
        const { labels } = this;
        return html`<li class="notice">
            ${message}
            <a
                href="${BREAKING_CHANGES_URL}${section ? `#${section}` : ''}"
                target="_blank"
                rel="noopener"
                >${labels?.readMore}</a
            >
            <button
                type="button"
                title=${labels?.dismiss ?? ''}
                aria-label="${labels?.dismiss ?? ''}: ${item.name}"
                @click=${() =>
                    this._fire('issue-dismiss', { id: item.id, notice: id })}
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
                <button
                    type="button"
                    class="name"
                    title=${item.name}
                    aria-label="${labels?.find ?? ''}: ${item.name}"
                    ?disabled=${item.missing}
                    @click=${() => this._fire('issue-find', { id: item.id })}
                >
                    ${item.name}
                </button>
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
        // What each hide button has hidden
        const hidden = this.items.reduce(
            (count, { issues }) =>
                count + byType(issues).filter((group) => group.hidden).length,
            0,
        );
        return html`<div class="header">
                <h2>${this.labels?.title}</h2>
                ${
                    hidden
                        ? html`<label>
                              <input
                                  type="checkbox"
                                  .checked=${this._showHidden}
                                  @change=${(e: Event) => {
                                      this._showHidden = (
                                          e.target as HTMLInputElement
                                      ).checked;
                                  }}
                              />${this.labels?.showHidden} (${hidden})</label
                          >`
                        : nothing
                }
            </div>
            ${items.length === 0 ? html`<p>${this.labels?.empty}</p>` : nothing}
            ${repeat(
                byFlow(items),
                ({ flow }) => flow?.id,
                (group) =>
                    html`${group.flow ? html`<h3>${group.flow.name}</h3>` : nothing}
                        <ul>
                            ${repeat(
                                group.items,
                                ({ id }) => id,
                                (item) => this._renderItem(item),
                            )}
                        </ul>`,
            )}`;
    }
}

defineElement('ha-ws-issue-list', HaIssueList);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-issue-list': HaIssueList;
    }
}
