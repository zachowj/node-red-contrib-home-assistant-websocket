import { css, html, LitElement, nothing, PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import Sortable from 'sortablejs';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';

/** `update` replaces this row's item; it fires `change`. */
export type RenderItem<T> = (
    item: T,
    index: number,
    update: (item: T) => void,
) => unknown;

/**
 * The add/remove/reorder list every other list is built on. `value` is the
 * array of items, read and written by the node editor; the list never trims,
 * dedupes or otherwise touches them.
 *
 * `renderItem` renders a row's controls into the list's shadow root and
 * `createItem` makes the item for a new row. Rows are told apart by internal
 * keys, so a row keeps its DOM while others change. With `sortable`, rows move
 * by dragging the handle or with Alt+Up/Down on it.
 *
 * Fires `change` `{value}` with the new array, on user input only. Native and
 * nested `change` events from inside a row don't get out.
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
    @property({ type: Boolean }) sortable = false;
    @property({ attribute: false }) renderItem: RenderItem<T> = () => nothing;
    @property({ attribute: false }) createItem: () => T = () => '' as T;

    @state() private _announcement = '';

    private _keys: number[] = [];
    /** The array `_keys` belongs to. */
    private _keyed?: T[];
    private _nextKey = 0;
    private _sortable?: Sortable;

    constructor() {
        super();
        // a value set before the element was defined is already in place
        if (!this.value) this.value = [];
    }

    static styles = css`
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

        .title {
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

        ol {
            margin: 0;
            padding: 0;
            list-style: none;
        }

        .row {
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 6px;
            border-bottom: 1px solid var(--nrwc-border-color-subtle, #ddd);
            background: var(--nrwc-background, #fff);
        }

        .row.sortable-ghost {
            opacity: 0.4;
        }

        .content {
            display: flex;
            flex: 1;
            align-items: center;
            gap: 6px;
            min-width: 0;
        }

        .content > * {
            flex: 1;
            min-width: 0;
        }

        .content input:not([type='checkbox']) {
            box-sizing: border-box;
            height: 34px;
            padding: 6px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            color: inherit;
            font: inherit;
        }

        button {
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

        button:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        button:focus-visible {
            outline: 1px solid var(--nrwc-focus-ring-color, #5596e6);
        }

        .handle,
        .remove {
            width: 24px;
            height: 24px;
            padding: 0;
        }

        .handle {
            border-color: transparent;
            background: none;
            color: var(--nrwc-text-color-muted, #aaa);
            cursor: grab;
        }

        .empty {
            padding: 12px;
            border-bottom: 1px solid var(--nrwc-border-color-subtle, #ddd);
            color: var(--nrwc-text-color-secondary, #888);
            text-align: center;
            font-size: 12px;
        }

        .add {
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
    }

    protected override updated() {
        if (!this.sortable) {
            this._destroySortable();
            return;
        }
        const list = this.renderRoot.querySelector('ol');
        if (this._sortable || !list) return;
        this._sortable = new Sortable(list, {
            animation: 150,
            draggable: '.row',
            handle: '.handle',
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

    /** A value from the node editor gets new keys: every row is new. */
    private _syncKeys() {
        if (this.value === this._keyed) return;
        this._keyed = this.value;
        this._keys = this._keyed.map(() => this._nextKey++);
    }

    private _commit(items: T[], keys: number[]) {
        this._keys = keys;
        this._keyed = items;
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
        const items = [...this.value];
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

    private _add() {
        this._syncKeys();
        this._commit(
            [...this.value, this.createItem()],
            [...this._keys, this._nextKey++],
        );
    }

    private async _remove(key: number) {
        this._syncKeys();
        const index = this._keys.indexOf(key);
        if (index < 0) return;
        const hadFocus = !!this._row(key)?.matches(':focus-within');
        this._commit(
            this.value.filter((_item, i) => i !== index),
            this._keys.filter((k) => k !== key),
        );
        if (!hadFocus) return;
        // keep focus in the list, on the row that took this one's place
        await this.updateComplete;
        const next = this._keys[Math.min(index, this._keys.length - 1)];
        (
            this._row(next)?.querySelector<HTMLElement>('.remove') ??
            this.renderRoot.querySelector<HTMLElement>('.add')
        )?.focus();
    }

    private _update(key: number, item: T) {
        this._syncKeys();
        const index = this._keys.indexOf(key);
        // a late update from a row that's gone
        if (index < 0) return;
        const items = [...this.value];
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
        this._announcement = t('list.moved', {
            position: to + 1,
            count: this._keys.length,
        });
        // moving the row's node drops its focus
        await this.updateComplete;
        this._row(key)?.querySelector<HTMLElement>('.handle')?.focus();
    }

    private _row(key: number) {
        return this.renderRoot.querySelector<HTMLElement>(
            `.row[data-key="${key}"]`,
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
                ${this.renderItem(item, index, (next) =>
                    this._update(key, next),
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

    override render() {
        return html`<div class="header">
                ${
                    this.label
                        ? html`<span class="title" id="title"
                              >${this.label}</span
                          >`
                        : nothing
                }
                <slot name="header"></slot>
            </div>
            <div class="box">
                <ol
                    aria-labelledby=${this.label ? 'title' : nothing}
                    @change=${(e: Event) => e.stopPropagation()}
                >
                    ${repeat(
                        this.value,
                        (_item, index) => this._keys[index],
                        (item, index) => this._renderRow(item, index),
                    )}
                </ol>
                ${
                    this.value.length === 0
                        ? html`<div class="empty">${t('list.empty')}</div>`
                        : nothing
                }
                <button type="button" class="add" @click=${this._add}>
                    + ${t('common.add')}
                </button>
            </div>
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
