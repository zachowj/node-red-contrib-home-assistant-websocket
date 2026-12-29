import { virtualize } from '@lit-labs/virtualizer/virtualize.js';
import { html, LitElement, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';

import { defineElement } from '../../utils/define-element.js';
import {
    ICON_STYLES,
    isSvgIcon,
    renderIcon,
    renderIconSpace,
} from '../../utils/icons.js';

export interface ListboxItem {
    value: string;
    label: string;
    disabled?: boolean;
    /** An inline SVG string or a CSS class string, shown before the label. */
    icon?: string;
    /** Secondary text, shown after the label, or under it with `twoLine`. */
    description?: string;
    /** Where the item belongs, before the description. Only with `twoLine`. */
    context?: string;
}

export interface OptionSelectDetail {
    value: string;
    index: number;
}

let instanceCounter = 0;
// How long to wait, in frames, for the virtualizer to render and settle
const MAX_FRAMES = 20;
// Typing within this time extends the type-ahead search
const TYPE_AHEAD_MS = 500;

const STYLES = `
ha-ws-listbox { display: block; }
ha-ws-listbox .nrwc-listbox {
    box-sizing: border-box;
    overflow: auto;
    outline: none;
    background: var(--nrwc-background, #fff);
}
/* The virtualizer's hidden end marker would take the page's line height and
   give a short list a scrollbar. It is pulled up 2px, so that is its height;
   at 0 WebKit can't scroll to it. */
ha-ws-listbox .nrwc-listbox > :not(.nrwc-option) {
    height: 2px;
    overflow: hidden;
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
ha-ws-listbox .nrwc-icon { margin-right: 6px; }
ha-ws-listbox .nrwc-description {
    margin-inline-start: auto;
    padding-inline-start: 8px;
    font-size: 11px;
    font-style: italic;
    opacity: 0.6;
}
ha-ws-listbox .nrwc-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
ha-ws-listbox .nrwc-text .nrwc-label,
ha-ws-listbox .nrwc-text .nrwc-details,
ha-ws-listbox .nrwc-text .nrwc-description { overflow: hidden; text-overflow: ellipsis; }
ha-ws-listbox .nrwc-text .nrwc-details { font-size: 11px; }
ha-ws-listbox .nrwc-text .nrwc-details,
ha-ws-listbox .nrwc-text .nrwc-description {
    margin: 0;
    padding: 0;
    font-style: normal;
    font-weight: 400;
    opacity: 1;
    color: var(--nrwc-text-color-secondary, var(--red-ui-secondary-text-color, #888));
}
${ICON_STYLES}
ha-ws-listbox .nrwc-option[aria-selected='true'] { font-weight: 600; }
ha-ws-listbox .nrwc-option[aria-disabled='true'] { opacity: 0.5; cursor: default; }
ha-ws-listbox .nrwc-option[data-active],
ha-ws-listbox .nrwc-option:hover:not([aria-disabled='true']) {
    background: var(--nrwc-background-hover, #e6e6e6);
}
ha-ws-listbox[readonly] .nrwc-option { cursor: default; }
/* nothing is about to be picked until the keyboard is in the list */
ha-ws-listbox[readonly] .nrwc-option[data-active]:not(:focus):not(:hover) {
    background: transparent;
}
ha-ws-listbox .nrwc-option:focus-visible,
ha-ws-listbox[virtual-focus] .nrwc-option[data-active] {
    box-shadow: inset 0 0 0 1px var(--nrwc-focus-ring-color, #ad1625);
}
`;

/**
 * Accessible, virtualized listbox. Renders in light DOM so that an owning
 * text input in the same tree can reference its options through
 * `aria-activedescendant` (IDREFs do not cross shadow roots).
 *
 * - `virtualFocus`: the owner (a text input) keeps DOM focus and drives the
 *   list through `moveActive()`/`selectActive()`, publishing `listboxId` as
 *   its `aria-controls` and `activeDescendantId` as its
 *   `aria-activedescendant`. `value` marks the selection but activates
 *   nothing: set `activeIndex` for that.
 * - otherwise roving tabindex: the active option is the only tab stop, and
 *   arrow keys, Home/End and type-ahead move focus.
 *
 * With `readonly`, rows can be scrolled through but not picked.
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
        const before = this._activeIndex;
        const active = this._items[before]?.value;
        this._items = items;
        this._hasIcons = items.some((item) => isSvgIcon(item.icon));
        this._activeIndex = this._enabledIndexOf(active);
        this._activeMoved =
            this._activeIndex >= 0 && this._activeIndex !== before;
    }

    @property() value = '';
    /**
     * Set to make the list multi-selectable: these values are the selected
     * ones and `value` marks nothing.
     */
    @property({ attribute: false }) selectedValues?: string[];
    @property() label = '';
    @property({ type: Boolean, reflect: true, attribute: 'virtual-focus' })
    virtualFocus = false;

    /** A list to look through: nothing can be picked. */
    @property({ type: Boolean, reflect: true }) readonly = false;

    @property({ type: Number, attribute: 'row-height' }) rowHeight = 28;
    /** Put descriptions under the labels; needs a `rowHeight` for two lines. */
    @property({ type: Boolean, attribute: 'two-line' }) twoLine = false;
    /** In a list with icons, keep their room on the rows without one. */
    @property({ type: Boolean, attribute: 'align-icons' }) alignIcons = false;

    @state() private _activeIndex = -1;
    // the rows the virtualizer currently has in the DOM
    @state() private _range = { first: 0, last: -1 };
    private _items: ListboxItem[] = [];
    private _activeMoved = false;
    private _hasIcons = false;
    private _refocus = false;
    private _revealFrame = 0;
    private _focusFrame = 0;
    private _parkingFocus = false;
    private _shown = false;
    private _typed = '';
    private _typedTimer = 0;
    private readonly _id = `ha-ws-listbox-${++instanceCounter}`;
    // ids follow values, so filtering never hands an id to another item
    private readonly _optionNumbers = new Map<string, number>();
    // a list in a closed popover can't scroll: catch up when it appears
    private readonly _resizeObserver = new ResizeObserver(() => {
        const shown = this.offsetHeight > 0;
        if (shown && !this._shown) this._reveal();
        this._shown = shown;
    });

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

    get listboxId(): string {
        return `${this._id}-list`;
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

    /**
     * Move the active option by `delta` enabled items, clamped to the ends.
     * With none active, down starts at the first and up at the last.
     */
    moveActive(delta: number): void {
        const direction = delta < 0 ? -1 : 1;
        let next =
            this._activeIndex < 0 && delta < 0
                ? this.items.length
                : this._activeIndex;
        for (let i = 0; i < Math.abs(delta); i++) {
            next = this._step(next, direction);
        }
        if (next >= 0 && next < this.items.length) this.activeIndex = next;
    }

    selectActive(): void {
        this._select(this._activeIndex);
    }

    /**
     * Roving focus only: move DOM focus to the active option, rendering it
     * first if needed. In virtual focus the owner keeps focus.
     */
    override focus(): void {
        if (this.virtualFocus) return;
        this._parkFocus();
        this._focusActive();
    }

    /**
     * Type-ahead: activate the next item whose label starts with what was
     * typed. One letter, repeated, cycles through its matches.
     */
    private _typeAhead(char: string): void {
        window.clearTimeout(this._typedTimer);
        this._typed += char.toLocaleLowerCase();
        this._typedTimer = window.setTimeout(
            () => (this._typed = ''),
            TYPE_AHEAD_MS,
        );
        const letters = [...this._typed];
        const repeated = letters.every((c) => c === letters[0]);
        const search = repeated ? letters[0] : this._typed;
        // a new search starts after the active item, a longer one stays on it
        const from = Math.max(this._activeIndex, 0) + (repeated ? 1 : 0);
        const count = this.items.length;
        for (let n = 0; n < count; n++) {
            const i = (from + n) % count;
            const { label, disabled } = this.items[i];
            if (disabled || !label.toLocaleLowerCase().startsWith(search)) {
                continue;
            }
            this.activeIndex = i;
            this._focusActive();
            return;
        }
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

    private _enabledIndexOf(value: string | undefined): number {
        return this.items.findIndex((i) => i.value === value && !i.disabled);
    }

    private _optionId(index: number): string {
        const value = this.items[index]?.value ?? '';
        let n = this._optionNumbers.get(value);
        if (n === undefined) {
            n = this._optionNumbers.size;
            this._optionNumbers.set(value, n);
        }
        return `${this._id}-opt-${n}`;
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
    private _reveal(framesLeft = MAX_FRAMES, stableFrames = 0): void {
        cancelAnimationFrame(this._revealFrame);
        if (this._activeIndex < 0) return;
        const inPlace = this._scrollToActive();
        if (stableFrames >= 2 || framesLeft === 0) return;
        this._revealFrame = requestAnimationFrame(() =>
            this._reveal(framesLeft - 1, inPlace ? stableFrames + 1 : 0),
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

    connectedCallback(): void {
        super.connectedCallback();
        this._resizeObserver.observe(this);
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        this._resizeObserver.disconnect();
        this._shown = false;
        cancelAnimationFrame(this._revealFrame);
        cancelAnimationFrame(this._focusFrame);
        window.clearTimeout(this._typedTimer);
        this._typed = '';
    }

    private _select(index: number): void {
        const item = this.items[index];
        if (this.readonly || !item || item.disabled) return;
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

    private _focusActive(framesLeft = MAX_FRAMES): void {
        cancelAnimationFrame(this._focusFrame);
        const row = this._row(this._activeIndex);
        if (row) {
            // a plain focus() would scroll the list's ancestors too
            row.focus({ preventScroll: true });
            return;
        }
        if (framesLeft === 0) return;
        // wait for the virtualizer to render the row, unless the user leaves
        this._focusFrame = requestAnimationFrame(() => {
            if (this._hasFocus) this._focusActive(framesLeft - 1);
        });
    }

    // Keep focus in the list while rows it may be on are replaced
    private _parkFocus(): void {
        this._parkingFocus = true;
        this._scroller?.focus({ preventScroll: true });
        this._parkingFocus = false;
    }

    private _onKeydown(e: KeyboardEvent): void {
        // Ctrl+Enter and the like belong to the Node-RED editor
        if (this.virtualFocus || e.ctrlKey || e.metaKey || e.altKey) return;
        // a space belongs to a search already under way, else it selects
        if (e.key.length === 1 && (e.key !== ' ' || this._typed)) {
            // Node-RED's single-key shortcuts must not see the search
            e.preventDefault();
            e.stopPropagation();
            this._typeAhead(e.key);
            return;
        }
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
        const focused = this.querySelector('[role="option"]:focus');
        if (focused) {
            const index = Number(focused.getAttribute('aria-posinset')) - 1;
            if (index < first || index > last) this._parkFocus();
        }
        this._range = { first, last };
    }

    // The user is scrolling or pressing: stop moving the list under them
    private _stopReveal(): void {
        cancelAnimationFrame(this._revealFrame);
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

    protected willUpdate(changed: Map<PropertyKey, unknown>): void {
        // a focused option may be about to be filtered out
        if (changed.has('items') && !this.virtualFocus && this._hasFocus) {
            this._parkFocus();
            this._refocus = true;
        }
        // Roving only: keep the tab stop on the selection while focus is
        // elsewhere
        if (this.virtualFocus) return;
        if (!changed.has('items') && !changed.has('value')) return;
        const moved = changed.has('value') && !this._hasFocus;
        if (this._activeIndex >= 0 && !moved) return;
        const selected = this._enabledIndexOf(this.value);
        this._activeIndex = selected >= 0 ? selected : this._step(-1, 1);
        this._reveal();
    }

    protected updated(): void {
        if (this._activeMoved) this._reveal();
        if (this._refocus) this._focusActive();
        this._activeMoved = false;
        this._refocus = false;
    }

    private _renderOption(item: ListboxItem, index: number) {
        const active = index === this._activeIndex;
        return html`<div
            id=${this._optionId(index)}
            class="nrwc-option"
            role="option"
            data-value=${item.value}
            title=${this.twoLine ? this._titleOf(item) : nothing}
            aria-selected=${this._isSelected(item) ? 'true' : 'false'}
            aria-posinset=${index + 1}
            aria-setsize=${this.items.length}
            aria-disabled=${item.disabled ? 'true' : nothing}
            style=${styleMap({ height: `${this.rowHeight}px` })}
            tabindex=${this.virtualFocus ? nothing : active ? '0' : '-1'}
            ?data-active=${active}
            @click=${() => this._select(index)}
        >
            ${this._renderIcon(item.icon)}${this._renderText(item)}
        </div>`;
    }

    private _renderIcon(icon: string | undefined) {
        if (isSvgIcon(icon)) return renderIcon(icon);
        return this.alignIcons && this._hasIcons ? renderIconSpace() : nothing;
    }

    private _isSelected(item: ListboxItem): boolean {
        return this.selectedValues
            ? this.selectedValues.includes(item.value)
            : item.value === this.value;
    }

    /** All of the row's text, for hover: it may be cut off with an ellipsis. */
    private _titleOf({ label, context, description }: ListboxItem): string {
        return [label, context, description].filter(Boolean).join('\n');
    }

    private _renderText({ label, context, description }: ListboxItem) {
        if (!this.twoLine) {
            if (!description) return label;
            return html`${label}<span class="nrwc-description"
                    >${description}</span
                >`;
        }
        if (!description && !context) return label;
        const details = description
            ? html`<span class="nrwc-description">${description}</span>`
            : nothing;
        return html`<span class="nrwc-text"
            ><span class="nrwc-label">${label}</span>${
                context
                    ? html`<span class="nrwc-details"
                          ><span class="nrwc-context">${context}</span
                          >${description ? ' · ' : nothing}${details}</span
                      >`
                    : details
            }</span
        >`;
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
                id=${this.listboxId}
                class="nrwc-listbox"
                style=${styleMap({
                    // the virtualizer needs a definite height, and would
                    // otherwise force at least 150px on a short list
                    height: `min(var(--nrwc-listbox-height, 240px), ${this.items.length * this.rowHeight}px)`,
                    minHeight: '0',
                })}
                role="listbox"
                aria-label=${this.label || nothing}
                aria-multiselectable=${this.selectedValues ? 'true' : nothing}
                tabindex=${this._listTabindex()}
                @keydown=${this._onKeydown}
                @mousedown=${this._onMousedown}
                @wheel=${this._stopReveal}
                @pointerdown=${this._stopReveal}
                @focus=${this._onListFocus}
                @rangeChanged=${this._onRangeChanged}
            >
                ${virtualize({
                    items: this.items,
                    // when the list shrinks, the virtualizer first renders
                    // its old range: rows past the end have no item
                    renderItem: (item: ListboxItem, index: number) =>
                        item ? this._renderOption(item, index) : html``,
                    keyFunction: (item: ListboxItem, index: number) =>
                        item ? item.value : index,
                    scroller: true,
                })}
            </div>`;
    }
}

defineElement('ha-ws-listbox', NRListbox);
