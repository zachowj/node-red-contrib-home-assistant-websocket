import { virtualize } from '@lit-labs/virtualizer/virtualize.js';
import { html, LitElement, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';

import { defineElement } from '../../utils/define-element.js';

export interface ListboxItem {
    value: string;
    label: string;
    disabled?: boolean;
}

export interface OptionSelectDetail {
    value: string;
    index: number;
}

let instanceCounter = 0;

const STYLES = `
ha-ws-listbox { display: block; }
ha-ws-listbox .nrwc-listbox {
    box-sizing: border-box;
    overflow: auto;
    outline: none;
    background: var(--nrwc-listbox-background, var(--red-ui-secondary-background, #fff));
}
ha-ws-listbox .nrwc-option {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    width: 100%;
    padding: 0 8px;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    cursor: pointer;
    outline: none;
}
ha-ws-listbox .nrwc-option[aria-selected='true'] { font-weight: 600; }
ha-ws-listbox .nrwc-option[aria-disabled='true'] { opacity: 0.5; cursor: default; }
ha-ws-listbox .nrwc-option[data-active],
ha-ws-listbox .nrwc-option:hover:not([aria-disabled='true']) {
    background: var(--nrwc-listbox-active-background, var(--red-ui-list-item-background-hover, #f0f0f0));
}
ha-ws-listbox .nrwc-option:focus-visible,
ha-ws-listbox[virtual-focus] .nrwc-option[data-active] {
    box-shadow: inset 0 0 0 1px var(--nrwc-listbox-focus-color, var(--red-ui-focus-color, #3b82f6));
}
`;

/**
 * Accessible, virtualized listbox. Renders in light DOM so that an owning
 * text input in the same tree can reference its options through
 * `aria-activedescendant` (IDREFs do not cross shadow roots).
 *
 * - `virtualFocus`: the owner (a text input) keeps DOM focus and drives the
 *   list through `moveActive()`/`selectActive()`, publishing
 *   `activeDescendantId` as its `aria-activedescendant`.
 * - otherwise roving tabindex: the active option is the only tab stop and
 *   arrow keys move focus.
 *
 * Rows have a fixed height (`rowHeight`, default 28px) so the list can scroll
 * to an unrendered index by arithmetic.
 *
 * @fires option-select - `{value, index}` when an option is chosen
 */
export class NRListbox extends LitElement {
    /** Values must be unique. Replace the array to change it. */
    @property({ attribute: false })
    get items(): ListboxItem[] {
        return this._items;
    }

    // The active option follows its value into the new items. Done here, not
    // in willUpdate, so the owner can filter and then activate synchronously.
    set items(items: ListboxItem[]) {
        const active = this._items[this._activeIndex]?.value;
        this._items = items;
        this._activeIndex = items.findIndex(
            (i) => i.value === active && !i.disabled,
        );
    }

    @property() value = '';
    @property() label = '';
    @property({ type: Boolean, reflect: true, attribute: 'virtual-focus' })
    virtualFocus = false;

    @property({ type: Number, attribute: 'row-height' }) rowHeight = 28;

    @state() private _activeIndex = -1;
    // the rows the virtualizer currently has in the DOM
    @state() private _range = { first: 0, last: -1 };
    private _items: ListboxItem[] = [];
    private _revealFrame = 0;
    private _parkingFocus = false;
    private readonly _id = `ha-ws-listbox-${++instanceCounter}`;

    protected createRenderRoot(): HTMLElement {
        return this;
    }

    get activeIndex(): number {
        return this._activeIndex;
    }

    set activeIndex(index: number) {
        this._activeIndex = index;
        this._reveal();
    }

    get activeDescendantId(): string | null {
        return this._activeIndex >= 0
            ? this._optionId(this._activeIndex)
            : null;
    }

    activateFirst(): void {
        this.activeIndex = this._step(-1, 1);
    }

    activateLast(): void {
        this.activeIndex = this._step(this.items.length, -1);
    }

    /** Move the active option by one enabled item, clamped to the ends. */
    moveActive(delta: 1 | -1): void {
        const next = this._step(this._activeIndex, delta);
        if (next >= 0) this.activeIndex = next;
    }

    selectActive(): void {
        this._select(this._activeIndex);
    }

    private _step(from: number, delta: 1 | -1): number {
        for (
            let i = from + delta;
            i >= 0 && i < this.items.length;
            i += delta
        ) {
            if (!this.items[i].disabled) return i;
        }
        return from >= 0 && from < this.items.length ? from : -1;
    }

    private _optionId(index: number): string {
        return `${this._id}-opt-${index}`;
    }

    private get _scroller(): HTMLElement | null {
        return this.querySelector<HTMLElement>('.nrwc-listbox');
    }

    /**
     * Keeps the active option in view. One write is not enough: the
     * virtualizer estimates where unrendered rows are and corrects itself (and
     * the scroll position) afterwards. So check again each frame until the
     * position holds.
     */
    private _reveal(framesLeft = 20, held = 0): void {
        cancelAnimationFrame(this._revealFrame);
        if (this._activeIndex < 0) return;
        const inPlace = this._scrollToActive();
        if (held >= 2 || framesLeft === 0) return;
        this._revealFrame = requestAnimationFrame(() =>
            this._reveal(framesLeft - 1, inPlace ? held + 1 : 0),
        );
    }

    /**
     * Adjusts the list's own scrollTop; never uses scrollIntoView, which also
     * scrolls the list's ancestors. A rendered row is aligned by its real box,
     * an unrendered one by arithmetic. Returns true if the row is in view.
     */
    private _scrollToActive(): boolean {
        const scroller = this._scroller;
        if (!scroller?.clientHeight) return false;
        const box = scroller.getBoundingClientRect();
        const row = this._row(this._activeIndex)?.getBoundingClientRect();
        const top = row
            ? row.top - box.top
            : this._activeIndex * this.rowHeight - scroller.scrollTop;
        const bottom = top + this.rowHeight;
        let delta = 0;
        if (top < -1) delta = top;
        else if (bottom > scroller.clientHeight + 1) {
            delta = bottom - scroller.clientHeight;
        }
        scroller.scrollTop += delta;
        return !!row && delta === 0;
    }

    private _row(index: number): HTMLElement | null {
        return this.querySelector<HTMLElement>(`#${this._optionId(index)}`);
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        cancelAnimationFrame(this._revealFrame);
    }

    private _select(index: number): void {
        const item = this.items[index];
        if (!item || item.disabled) return;
        this._activeIndex = index;
        if (!this.virtualFocus && this._hasFocus) this._focusActive();
        this.value = item.value;
        this.dispatchEvent(
            new CustomEvent<OptionSelectDetail>('option-select', {
                detail: { value: item.value, index },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _focusActive(): void {
        // wait for the virtualizer to render the target row
        const tryFocus = (attempts: number) => {
            const row = this._row(this._activeIndex);
            // a plain focus() would scroll the list's ancestors too
            if (row) row.focus({ preventScroll: true });
            else if (attempts > 0)
                requestAnimationFrame(() => tryFocus(attempts - 1));
        };
        tryFocus(20);
    }

    private _onKeydown(e: KeyboardEvent): void {
        // Ctrl+Enter and the like belong to the Node-RED editor
        if (this.virtualFocus || e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.key) {
            case 'ArrowDown':
                this.moveActive(1);
                break;
            case 'ArrowUp':
                this.moveActive(-1);
                break;
            case 'Home':
                this.activateFirst();
                break;
            case 'End':
                this.activateLast();
                break;
            case 'Enter':
            case ' ':
                this.selectActive();
                e.preventDefault();
                return;
            default:
                return;
        }
        e.preventDefault();
        this._focusActive();
    }

    private _onMousedown(e: MouseEvent): void {
        // keep focus where it is (the owning input, or the current option),
        // whether the press lands on an option or on the scrollbar
        e.preventDefault();
    }

    /**
     * The virtualizer is about to replace the rendered rows. If the focused
     * row is going away, park focus on the list so it doesn't fall to <body>.
     */
    private _onRangeChanged(e: Event & { first: number; last: number }): void {
        const { first, last } = e;
        const index = this._activeIndex;
        const leaving = index < first || index > last;
        if (leaving && this._row(index)?.matches(':focus')) {
            this._parkingFocus = true;
            this._scroller?.focus({ preventScroll: true });
            this._parkingFocus = false;
        }
        this._range = { first, last };
    }

    // Tab reached the list itself because the active row wasn't rendered
    private _onListFocus(): void {
        if (this.virtualFocus || this._parkingFocus) return;
        this._reveal();
        this._focusActive();
    }

    private get _hasFocus(): boolean {
        const root = this.getRootNode() as Document | ShadowRoot;
        return this.contains(root.activeElement);
    }

    // Roving only: keep the tab stop on the selection while focus is elsewhere
    protected willUpdate(changed: Map<PropertyKey, unknown>): void {
        if (this.virtualFocus) return;
        if (!changed.has('items') && !changed.has('value')) return;
        const moved = changed.has('value') && !this._hasFocus;
        if (this._activeIndex >= 0 && !moved) return;
        const selected = this.items.findIndex(
            (i) => i.value === this.value && !i.disabled,
        );
        this._activeIndex = selected >= 0 ? selected : this._step(-1, 1);
        this._reveal();
    }

    private _renderOption(item: ListboxItem, index: number) {
        const active = index === this._activeIndex;
        return html`<div
            id=${this._optionId(index)}
            class="nrwc-option"
            role="option"
            aria-selected=${item.value === this.value ? 'true' : 'false'}
            aria-posinset=${index + 1}
            aria-setsize=${this.items.length}
            aria-disabled=${item.disabled ? 'true' : nothing}
            style=${styleMap({ height: `${this.rowHeight}px` })}
            tabindex=${this.virtualFocus ? nothing : active ? '0' : '-1'}
            ?data-active=${active}
            @click=${() => this._select(index)}
        >
            ${item.label}
        </div>`;
    }

    /**
     * The list is a tab stop only when roving and the active row isn't there
     * to be one. Otherwise -1: browsers make bare scrollers focusable.
     */
    private _listTabindex(): string {
        const { first, last } = this._range;
        const index = this._activeIndex;
        const rendered = index >= first && index <= last;
        return !this.virtualFocus && !rendered ? '0' : '-1';
    }

    protected render() {
        return html`<style>
                ${STYLES}
            </style>
            <div
                class="nrwc-listbox"
                style=${styleMap({
                    // the virtualizer needs a definite height, and would
                    // otherwise force at least 150px on a short list
                    height: `min(var(--nrwc-listbox-height, 240px), ${this.items.length * this.rowHeight}px)`,
                    minHeight: '0',
                })}
                role="listbox"
                aria-label=${this.label || nothing}
                tabindex=${this._listTabindex()}
                @keydown=${this._onKeydown}
                @mousedown=${this._onMousedown}
                @focus=${this._onListFocus}
                @rangeChanged=${this._onRangeChanged}
            >
                ${virtualize({
                    items: this.items,
                    renderItem: (item: ListboxItem, index: number) =>
                        this._renderOption(item, index),
                    keyFunction: (item: ListboxItem) => item.value,
                    scroller: true,
                })}
            </div>`;
    }
}

defineElement('ha-ws-listbox', NRListbox);
