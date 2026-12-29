import '../NRMenu/NRMenu.js';

import {
    css,
    type CSSResultGroup,
    html,
    LitElement,
    nothing,
    PropertyValues,
} from 'lit';
import { property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import Sortable from 'sortablejs';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import { errorStyles, renderError } from '../FormRow/error-message.js';
import { errorBorderColor } from '../FormRow/form-row-styles.js';
import type { MenuItem, MenuSelectDetail } from '../NRMenu/NRMenu.js';

/**
 * `update` replaces this row's item; it fires `change`. `serverId` is the
 * list's own, for a control that shows a server's data.
 */
export type RenderItem<T> = (
    item: T,
    index: number,
    update: (item: T) => void,
    serverId: string,
) => unknown;

/** One of several add buttons, each making its own kind of item. */
export interface AddButton<T> {
    /** Already translated. */
    label: string;
    createItem: () => T;
}

/**
 * One add button that opens a menu of the kinds of item to add. With no
 * `items` the button is disabled.
 */
export interface AddMenu<T> {
    /** Already translated. */
    label: string;
    items: MenuItem[];
    /** Makes the item for the chosen `MenuItem.value`. */
    createItem: (value: string) => T;
    /** Already translated: the tooltip of the disabled button. */
    emptyTitle?: string;
}

/**
 * The generic add/remove/reorder list that other lists build on. `value` is the
 * array of items, read and written by the node editor; the list never trims,
 * dedupes or otherwise touches them.
 *
 * `renderItem` renders a row's controls into the list's shadow root and
 * `createItem` makes the item for a new row; for more than one kind of item, give
 * `addButtons` instead, or `addMenu` for one button that opens a menu of the
 * kinds (the new row's first control then takes focus). Rows are told apart by internal
 * keys, so a row keeps its DOM while others change. With `sortable`, rows move
 * by dragging the handle or with Alt+Up/Down on it.
 *
 * Rows re-render only when the list's own properties change: after changing
 * something else `renderItem` reads, pass a new function or call
 * `requestUpdate()`. Setting a different array rebuilds every row, so a
 * wrapper that binds `value` passes the `change` array back as it is. A
 * consumer's styles don't reach the rows: style row content inline (its
 * elements share the width equally by default).
 *
 * A `serverId` (`server-id`) reaches the rows through `renderItem`.
 *
 * An `error`, already translated, shows under the list and marks it invalid,
 * only while the node editor sets it.
 *
 * Fires `change` `{value}` with the new array, on user input only. The `change`
 * and `value-changed` events of a row's controls don't get out.
 *
 * Slot: `header`, for buttons beside the `label`.
 *
 * Tag: `<ha-ws-editable-list>`
 */
export class NREditableList<T = string> extends ValueElementMixin<
    typeof LitElement,
    unknown[]
>(LitElement) {
    declare value: T[];

    @property() label = '';
    @property() error = '';
    /** The server config whose data the rows' controls show. */
    @property({ attribute: 'server-id' }) serverId = '';
    @property({ type: Boolean }) required = false;
    @property({ type: Boolean }) sortable = false;
    @property({ attribute: false }) renderItem: RenderItem<T> = () => nothing;
    @property({ attribute: false }) createItem: () => T = () => '' as T;
    @property({ attribute: false }) addButtons?: AddButton<T>[];
    @property({ attribute: false }) addMenu?: AddMenu<T>;
    /** Moves focus to a new row's first control when it is added. */
    @property({ type: Boolean, attribute: 'focus-new-row' }) focusNewRow =
        false;

    @state() private _menuOpen = false;

    @state() private _announcement = '';

    private _keys: number[] = [];
    /** The `value` that `_keys` belongs to. */
    private _keysFor?: T[];
    private _nextKey = 0;
    private _sortable?: Sortable;

    constructor() {
        super();
        // a value set before the element was defined is already in place
        if (!this.value) this.value = [];
    }

    static styles: CSSResultGroup = css`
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
        }

        .header {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .header > .title {
            flex: 1;
            margin-bottom: 4px;
        }

        slot[name='header'] {
            display: flex;
            margin-left: auto;
        }

        ::slotted([slot='header']) {
            margin-bottom: 4px;
        }

        .box {
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
        }

        .box.invalid {
            border-color: ${errorBorderColor};
        }

        ${errorStyles}

        ol {
            margin: 0;
            padding: 0;
            list-style: none;
        }

        ol > .row {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: var(--nrwc-list-row-padding, 6px);
            border-bottom: 1px solid var(--nrwc-border-color-subtle, #ddd);
            background: var(--nrwc-background, #fff);
        }

        ol > .sortable-ghost {
            opacity: 0.4;
        }

        .row > .content {
            display: flex;
            flex: 1;
            align-items: center;
            gap: 6px;
            min-width: 0;
        }

        .row > .content > * {
            flex: 1;
            min-width: 0;
        }

        .row > .content input:not([type='checkbox']) {
            box-sizing: border-box;
            height: 34px;
            padding: 6px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            color: inherit;
            font: inherit;
        }

        .row > button,
        .box > .add {
            flex: none;
            margin: 0;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            background: var(--nrwc-button-background, #efefef);
            color: inherit;
            font: inherit;
            font-size: 12px;
            line-height: 1;
            cursor: pointer;
        }

        .row > button:hover,
        .box > .add:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        .row > button:focus-visible,
        .box > .add:focus-visible {
            outline: 1px solid var(--nrwc-focus-ring-color, #5596e6);
        }

        .row > .handle,
        .row > .remove {
            /* For a list whose rows are not best served by the middle */
            align-self: var(--nrwc-list-button-align, center);
            width: 24px;
            height: 24px;
            margin-top: var(--nrwc-list-button-offset, 0);
            padding: 0;
        }

        .row > .handle {
            border-color: transparent;
            background: none;
            color: var(--nrwc-text-color-muted, #aaa);
            cursor: grab;
        }

        .box > .empty {
            padding: 12px;
            border-bottom: 1px solid var(--nrwc-border-color-subtle, #ddd);
            color: var(--nrwc-text-color-secondary, #888);
            text-align: center;
            font-size: 12px;
        }

        .box > .add:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }

        .box > .add {
            margin: 4px 6px;
            padding: 4px 8px;
        }

        .announcement {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
    `;

    override connectedCallback() {
        super.connectedCallback();
        // to recreate the Sortable destroyed on disconnect
        if (this.hasUpdated) this.requestUpdate();
    }

    override disconnectedCallback() {
        super.disconnectedCallback();
        this._destroySortable();
    }

    protected override willUpdate(_changed: PropertyValues) {
        this._syncKeys();
        // a menu that went away or ran dry doesn't come back open
        if (this._menuOpen && !this.addMenu?.items.length) {
            this._menuOpen = false;
        }
    }

    protected override updated() {
        // the menu's trigger is rendered with it
        const menu = this.renderRoot.querySelector('ha-ws-menu');
        const trigger =
            this.renderRoot.querySelector<HTMLElement>('.menu-add') ?? null;
        if (menu && menu.anchor !== trigger) menu.anchor = trigger;

        if (!this.sortable) {
            this._destroySortable();
            return;
        }
        const list = this.renderRoot.querySelector('ol');
        if (this._sortable || !list) return;
        this._sortable = new Sortable(list, {
            animation: 150,
            draggable: 'ol > .row',
            handle: '.row > .handle',
            ghostClass: 'sortable-ghost',
            onEnd: ({ item, oldIndex, newIndex }) => {
                if (oldIndex === undefined || newIndex === undefined) return;
                // Sortable moved the node out of the markers Lit renders
                // between: drop it, and give the row a new key so Lit builds it
                // again in its place.
                item.remove();
                this._move(oldIndex, newIndex, this._nextKey++);
            },
        });
    }

    private _destroySortable() {
        this._sortable?.destroy();
        this._sortable = undefined;
    }

    /** What the rows show: a `value` that isn't an array has none. */
    private get _items(): T[] {
        return Array.isArray(this.value) ? this.value : [];
    }

    /** A value from the node editor gets new keys: every row is new. */
    private _syncKeys() {
        if (this.value === this._keysFor) return;
        this._keysFor = this.value;
        this._keys = this._items.map(() => this._nextKey++);
    }

    private _commit(items: T[], keys: number[]) {
        this._keys = keys;
        this._keysFor = items;
        this.value = items;
        this.dispatchEvent(
            new CustomEvent('change', {
                detail: { value: items },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _move(from: number, to: number, key = this._keys[from]) {
        const items = [...this._items];
        const keys = [...this._keys];
        items.splice(to, 0, ...items.splice(from, 1));
        keys.splice(from, 1);
        keys.splice(to, 0, key);

        if (from !== to) {
            this._commit(items, keys);
        } else {
            this._keys = keys;
            this.requestUpdate();
        }
    }

    private _add(createItem: () => T) {
        this._syncKeys();
        this._commit(
            [...this._items, createItem()],
            [...this._keys, this._nextKey++],
        );
    }

    /** Adds a row for the menu's item, and focuses it like any other add. */
    private _addFromMenu(value: string) {
        const menu = this.addMenu;
        if (!menu) return;
        this._menuOpen = false;
        this._addRow(() => menu.createItem(value), true);
    }

    private async _addRow(createItem: () => T, focus = this.focusNewRow) {
        this._add(createItem);
        if (!focus) return;
        await this.updateComplete;
        const content = this._row(
            this._keys[this._keys.length - 1],
        )?.querySelector<HTMLElement>(':scope > .content');
        // `focusVisible`: a click on the add control would otherwise leave the
        // new field without its focus ring
        const options = { preventScroll: true, focusVisible: true };
        (content?.firstElementChild as HTMLElement | null)?.focus(options);
        // a row of plain controls: its container isn't focusable
        if (content && !content.matches(':focus-within')) {
            content
                .querySelector<HTMLElement>('input, select, button')
                ?.focus(options);
        }
    }

    private _renderAdd() {
        const menu = this.addMenu;
        if (!menu) {
            return (
                this.addButtons ?? [
                    {
                        label: t('common.add'),
                        createItem: this.createItem,
                    },
                ]
            ).map(
                ({ label, createItem }) =>
                    html`<button
                        type="button"
                        class="add"
                        @click=${() => this._addRow(createItem)}
                    >
                        + ${label}
                    </button>`,
            );
        }
        const empty = menu.items.length === 0;
        return html`<button
                type="button"
                class="add menu-add"
                ?disabled=${empty}
                title=${empty && menu.emptyTitle ? menu.emptyTitle : nothing}
                @click=${() => (this._menuOpen = !this._menuOpen)}
            >
                + ${menu.label}
            </button>
            <ha-ws-menu
                .items=${menu.items}
                .open=${this._menuOpen && !empty}
                @menu-select=${(e: CustomEvent<MenuSelectDetail>) =>
                    this._addFromMenu(e.detail.value)}
                @popover-close=${() => (this._menuOpen = false)}
            ></ha-ws-menu>`;
    }

    private async _remove(key: number) {
        this._syncKeys();
        const index = this._keys.indexOf(key);
        if (index < 0) return;
        const hadFocus = !!this._row(key)?.matches(':focus-within');
        this._commit(
            this._items.filter((_item, i) => i !== index),
            this._keys.filter((k) => k !== key),
        );
        if (!hadFocus) return;
        // keep focus in the list, on the row that took this one's place
        await this.updateComplete;
        const next = this._keys[Math.min(index, this._keys.length - 1)];
        (
            this._row(next)?.querySelector<HTMLElement>(':scope > .remove') ??
            this.renderRoot.querySelector<HTMLElement>('.box > .add')
        )?.focus();
    }

    private _replaceItem(key: number, item: T) {
        this._syncKeys();
        const index = this._keys.indexOf(key);
        // a late update from a row that's gone
        if (index < 0) return;
        const items = [...this._items];
        items[index] = item;
        this._commit(items, this._keys);
    }

    private async _onHandleKeydown(key: number, event: KeyboardEvent) {
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!event.altKey || !step) return;
        event.preventDefault();
        event.stopPropagation();

        this._syncKeys();
        const from = this._keys.indexOf(key);
        const to = from + step;
        if (from < 0 || to < 0 || to >= this._keys.length) return;
        this._move(from, to);
        this._announce(
            t('list.moved', { position: to + 1, count: this._keys.length }),
        );
        // moving the row's node drops its focus
        await this.updateComplete;
        this._row(key)?.querySelector<HTMLElement>(':scope > .handle')?.focus();
    }

    private _announce(message: string) {
        // a live region stays silent when its text doesn't change
        this._announcement =
            message === this._announcement ? `${message}\u00a0` : message;
    }

    private _row(key: number) {
        return this.renderRoot.querySelector<HTMLElement>(
            `ol > .row[data-key="${key}"]`,
        );
    }

    private _renderRow(item: T, index: number) {
        const key = this._keys[index];
        return html`<li class="row" data-key=${key}>
            ${
                this.sortable
                    ? html`<button
                          type="button"
                          class="handle"
                          title=${t('list.dragHandle')}
                          aria-label=${t('list.dragHandle')}
                          @keydown=${(e: KeyboardEvent) =>
                              this._onHandleKeydown(key, e)}
                      >
                          <span aria-hidden="true">⋮⋮</span>
                      </button>`
                    : nothing
            }
            <div class="content">
                ${this.renderItem(
                    item,
                    index,
                    (next) => this._replaceItem(key, next),
                    this.serverId,
                )}
            </div>
            <button
                type="button"
                class="remove"
                title=${t('common.remove')}
                aria-label=${t('common.remove')}
                @click=${() => this._remove(key)}
            >
                <span aria-hidden="true">&times;</span>
            </button>
        </li>`;
    }

    /** What sits beside the label: the `header` slot, unless a subclass has its own. */
    protected renderHeader(): unknown {
        return html`<slot name="header"></slot>`;
    }

    override render() {
        return html`<div class="header">
                ${
                    this.label
                        ? html`<span class="title" id="title"
                              >${this.label}</span
                          >`
                        : nothing
                }
                ${this.renderHeader()}
            </div>
            <div class=${this.error ? 'box invalid' : 'box'}>
                <ol
                    aria-labelledby=${this.label ? 'title' : nothing}
                    aria-describedby=${this.error ? 'error' : nothing}
                    aria-invalid=${this.error ? 'true' : nothing}
                    aria-required=${this.required ? 'true' : nothing}
                    @change=${(e: Event) => e.stopPropagation()}
                    @value-changed=${(e: Event) => e.stopPropagation()}
                >
                    ${repeat(
                        this._items,
                        (_item, index) => this._keys[index],
                        (item, index) => this._renderRow(item, index),
                    )}
                </ol>
                ${
                    this._items.length === 0
                        ? html`<div class="empty">${t('list.empty')}</div>`
                        : nothing
                }
                ${this._renderAdd()}
            </div>
            ${renderError(this.error)}
            <div class="announcement" role="status">
                ${this._announcement}
            </div>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-editable-list': NREditableList<unknown>;
    }
}

defineElement('ha-ws-editable-list', NREditableList);
