import '../AnchoredPopover/AnchoredPopover.js';
import '../NRListbox/NRListbox.js';

import {
    type CSSResultGroup,
    html,
    nothing,
    type PropertyValues,
    unsafeCSS,
} from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

import {
    getHaDataSource,
    type HaDataKind,
    type HaDataSource,
} from '../../data/ha-data-source.js';
import { isDynamicValue } from '../../utils/dynamic-value.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import { filterItems } from '../../utils/filter-items.js';
import { ICON_STYLES, renderIcon } from '../../utils/icons.js';
import { t } from '../../utils/translate.js';
import { hasInputError, ValueElementMixin } from '../../utils/value-element.js';
import type { AnchoredPopover } from '../AnchoredPopover/AnchoredPopover.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';
import type {
    ListboxItem,
    NRListbox,
    OptionSelectDetail,
} from '../NRListbox/NRListbox.js';
import { haSelectorStyles } from './ha-selector-styles.js';

// Rows of the list: tall enough for a label over its description
const ROW_HEIGHT = 40;
const PAGE_SIZE = 10;

/**
 * A single item shown in the selector dropdown.
 */
export interface HaSelectorItem {
    /** Display label shown in the dropdown. */
    label: string;
    /** The actual value emitted on selection. */
    value: string;
    /** Optional secondary line shown below the label (e.g. entity domain or area). */
    description?: string;
    /** An inline SVG string, shown before the label in the list and field. */
    icon?: string;
}

/**
 * Abstract base class for Home Assistant registry selectors: a lib form row
 * holding a picker. The field shows the chosen item's name, with its id (or
 * what a subclass puts there) under it, and opens a
 * popover with a search input and the list. A value that isn't among the items
 * is kept and shown as it is; typed text becomes a value only through the
 * "Use …" row. A template or environment variable isn't marked "not found", and
 * the search opens with it.
 *
 * `value` is the selected id. What is set is what reads back, until the user
 * changes it. With `multiple` it is an array of ids, shown as Home Assistant
 * shows them: a list with a row per id, each with its own picker to change it
 * and a button to remove it, and an "Add" button below that opens the picker
 * for a new row.
 *
 * With `freeform`, see that property for how the search behaves.
 *
 * Field: Enter, Space, ArrowUp/ArrowDown or a click open the picker;
 * Delete/Backspace clears (when multiple, removes that row); with
 * `clearable` a button does too. Search:
 * arrows, PageUp/PageDown and Ctrl+Home/End move, Enter picks, Escape and Tab
 * close and return focus to the field.
 *
 * Items come from the registered `HaDataSource` for `server-id`, sorted by
 * label, and change with it. A selected id the server's data doesn't have is marked "not found";
 * before any data has arrived the list is empty. A static list can
 * be given as `items` instead.
 *
 * Subclasses set `_kinds` and implement `_itemsFrom`.
 *
 * @fires value-changed - `{value}` on a user's pick or removal only
 * @fires change - on the same, for Node-RED's validation
 */
export abstract class HaRegistrySelector extends ValueElementMixin<
    typeof FormRow,
    string | string[]
>(FormRow) {
    static override shadowRootOptions: ShadowRootInit = {
        ...FormRow.shadowRootOptions,
        delegatesFocus: true,
    };

    static override styles: CSSResultGroup = [
        formRowStyles,
        haSelectorStyles,
        unsafeCSS(ICON_STYLES),
    ];

    // ── Public API ─────────────────────────────────────────────────────────────

    @property({ type: Boolean }) multiple = false;

    /** Gives a single selector a button that clears its value. */
    @property({ type: Boolean }) clearable = false;

    /** Shown when nothing is selected. */
    @property() placeholder = '';

    /**
     * With `multiple`: always an empty row below the chosen ones, in place of
     * the add button. Filling it adds another empty row.
     */
    @property({ type: Boolean }) growing = false;

    @property({ type: Boolean, reflect: true }) disabled = false;

    /** The server config whose data the selector offers. */
    @property({ attribute: 'server-id' }) serverId = '';

    /**
     * Any text is a value (a pattern, say): none is marked "not found", the
     * search opens with the value to edit it, and Enter takes what is typed.
     */
    @property({ type: Boolean }) freeform = false;

    /** A static list, offered instead of the server's data. */
    @property({ type: Array }) items?: HaSelectorItem[];

    /** Restrict offered ids without changing the saved selection. */
    @property({ attribute: false }) allowedIds?: readonly string[];

    // Node-RED's validation marks the field it binds to with `input-error`
    @property({ attribute: 'class' }) _hostClass: string | null = null;

    // ── Internal state ──────────────────────────────────────────────────────────

    /** From the data source; `undefined` until the server's data arrives. */
    @state() private _sourceItems?: HaSelectorItem[];
    @state() private _opened = false;
    @state() private _search = '';
    @state() private _copied = false;
    /**
     * When multiple, the row the picker is open for: the number of rows is a
     * new one.
     */
    @state() private _editIndex?: number;

    @query('#control') private _field!: HTMLButtonElement;

    /** What the popover opens from: the row being edited, or the field. */
    private get _anchor(): HTMLElement {
        const index = this._editIndex;
        const row =
            this.multiple && index !== undefined
                ? this.renderRoot.querySelector<HTMLElement>(
                      `.entry-field[data-index="${index}"]`,
                  )
                : null;
        return row ?? this._field;
    }

    @query('ha-ws-anchored-popover') private _popover!: AnchoredPopover;
    @query('.search input') private _searchInput?: HTMLInputElement;
    @query('ha-ws-listbox') private _list?: NRListbox;

    private _unsubscribers: (() => void)[] = [];
    private _copiedTimeout = 0;
    // what the list shows, built once per update
    private _rows: ListboxItem[] = [];
    private _matchCount = 0;

    // ── Abstract contract ───────────────────────────────────────────────────────

    /** The kinds of data the items are built from. */
    protected abstract readonly _kinds: readonly HaDataKind[];

    /** The server's items, or `undefined` while its data hasn't arrived. */
    protected abstract _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined;

    /** The field's line under the chosen item's name. Default: its id. */
    protected _detailOf(
        id: string,
        _item: HaSelectorItem | undefined,
    ): string | undefined {
        return id;
    }

    /**
     * Narrow the offered items (from any source) before search filtering. Runs
     * on every update, so subclasses can filter on their own reactive
     * properties. Default: all items.
     */
    protected _visibleItems(items: HaSelectorItem[]): HaSelectorItem[] {
        return items;
    }

    /** The label of the button that adds a row when multiple. */
    protected get _addLabel(): string {
        return t('picker.add');
    }

    /** The field, where `delegatesFocus` would pick the first row. */
    override focus(options?: FocusOptions) {
        if (this._field) this._field.focus(options);
        else super.focus(options);
    }

    // ── Lifecycle ───────────────────────────────────────────────────────────────

    connectedCallback() {
        super.connectedCallback();
        this._subscribe();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._unsubscribe();
        window.clearTimeout(this._copiedTimeout);
        this._opened = false;
    }

    protected override willUpdate(changed: PropertyValues) {
        if (changed.has('serverId') && this.isConnected) this._subscribe();
        if (this.disabled) this._opened = false;
        if (this._opened) this._rows = this._buildRows();
    }

    protected override updated() {
        // the popover is anchored to the field, which exists only now; a
        // subclass may render another control instead of them
        if (this._popover) this._popover.anchor = this._anchor;
        const list = this._list;
        if (!list) return;
        // new items can take the active row away
        if (list.activeIndex < 0) list.activateFirst();
        this._linkSearchToList();
    }

    // ── Data ────────────────────────────────────────────────────────────────────

    private _subscribe() {
        this._unsubscribe();
        const source = getHaDataSource();
        if (source && this.serverId) {
            this._unsubscribers = this._kinds.map((kind) =>
                source.subscribe(this.serverId, kind, this._load),
            );
        }
        this._load();
    }

    private _unsubscribe() {
        this._unsubscribers.forEach((unsubscribe) => unsubscribe());
        this._unsubscribers = [];
    }

    private _load = () => {
        const source = getHaDataSource();
        const items =
            source && this.serverId
                ? this._itemsFrom(source, this.serverId)?.sort((a, b) =>
                      a.label.localeCompare(b.label),
                  )
                : undefined;
        // most pushes change states, not what is offered here
        if (!sameItems(items, this._sourceItems)) this._sourceItems = items;
    };

    private get _allItems(): HaSelectorItem[] {
        return this.items ?? this._sourceItems ?? [];
    }

    private get _offered(): HaSelectorItem[] {
        return this._visibleItems(this._allItems);
    }

    /** Whether the items should come from the server but it has sent none. */
    private get _awaitingData(): boolean {
        return !this.items && !this._sourceItems;
    }

    /** Whether the server's data lacks a selected id. */
    private _isMissing(id: string): boolean {
        if (this.freeform || this.items || !this._sourceItems) return false;
        if (isDynamicValue(id)) return false;
        return !this._sourceItems.some((item) => item.value === id);
    }

    /** The matching items, then a "Use …" row for text that is no item's id. */
    private _buildRows(): ListboxItem[] {
        const allowed = this.allowedIds && new Set(this.allowedIds);
        const offered = allowed
            ? this._offered.filter((item) => allowed.has(item.value))
            : this._offered;
        const matches = filterItems(offered, this._search).map(
            ({ value, label, description, icon }) => ({
                value,
                label,
                description: description === label ? undefined : description,
                icon,
            }),
        );
        this._matchCount = matches.length;
        const typed = this._search.trim();
        const known =
            offered.some((item) => item.value === typed) ||
            // picking it again would take it away: that is the chip's job
            (this.multiple && this._selected.includes(typed));
        if (!typed || known) {
            return matches;
        }
        const use = { value: typed, label: t('picker.use', { value: typed }) };
        // first is what Enter takes
        return this.freeform ? [use, ...matches] : [...matches, use];
    }

    // ── Value ───────────────────────────────────────────────────────────────────

    private get _selected(): string[] {
        const value: unknown = this.value;
        if (Array.isArray(value)) return value.map(String);
        if (value === '' || value === null || value === undefined) return [];
        return [String(value)];
    }

    /** A selected id's item. Looks past `_visibleItems`: it may hide it. */
    private _itemOf(id: string): HaSelectorItem | undefined {
        return this._allItems.find((item) => item.value === id);
    }

    private _nameOf(id: string): string {
        return this._itemOf(id)?.label ?? id;
    }

    /** The name and id in full, for hover: either may be cut off. */
    private _titleOf(id: string): string {
        const name = this._nameOf(id);
        return name === id ? id : `${name}\n${id}`;
    }

    /** Closes the picker without moving focus. */
    protected close() {
        this._opened = false;
    }

    /** A change made by the user. */
    protected commit(value: string | string[]) {
        this.value = value;
        this.emitValueChanged(value);
        // what Node-RED revalidates on
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    protected override get invalid() {
        return hasInputError(this._hostClass) ? 'true' : super.invalid;
    }

    private _removeAt(index: number) {
        this.commit(this._selected.filter((_, i) => i !== index));
    }

    // ── Picker ──────────────────────────────────────────────────────────────────

    private async _open(index?: number): Promise<void> {
        if (this._opened || this.disabled) return;
        this._editIndex = this.multiple
            ? (index ?? this._selected.length)
            : undefined;
        // text that is no item is edited where it is typed
        const [text = ''] = this.multiple ? [] : this._selected;
        this._search = this.freeform || isDynamicValue(text) ? text : '';
        this._opened = true;
        await this.updateComplete;
        await this._popover.updateComplete;
        const list = this._list;
        if (!this._opened || !list) return;
        const current = this._rows.findIndex(
            (row) => row.value === this._pickedId,
        );
        if (current >= 0) list.activeIndex = current;
        else list.activateFirst();
        this._linkSearchToList();
        this._searchInput?.focus({ preventScroll: true });
        // so that typing replaces it
        this._searchInput?.select();
    }

    /** The id the picker is for: what it marks as chosen. */
    private get _pickedId(): string | undefined {
        const index = this.multiple ? this._editIndex : 0;
        return index === undefined ? undefined : this._selected[index];
    }

    private _close(): void {
        this._opened = false;
        if (this.multiple) {
            // a row that was being added is gone, and with it the field
            const index = this._editIndex;
            this._editIndex = undefined;
            this._focusRow(index ?? this._selected.length);
        } else this._field.focus({ preventScroll: true });
    }

    // The list and its options are in this shadow root, so the input can point
    // at them. Set by hand: the list exists only after the input has rendered.
    private _linkSearchToList() {
        const input = this._searchInput;
        if (!input || !this._list) return;
        input.setAttribute('aria-controls', this._list.listboxId);
        const id = this._list.activeDescendantId;
        if (id) input.setAttribute('aria-activedescendant', id);
        else input.removeAttribute('aria-activedescendant');
    }

    private _move(delta: number) {
        this._list?.moveActive(delta);
        this._linkSearchToList();
    }

    private _onFieldClick() {
        if (this._opened) this._close();
        else this._open();
    }

    /** A click on one of the rows, to change it. */
    private _onRowClick(index: number) {
        const again = this._opened && this._editIndex === index;
        if (this._opened) this._close();
        if (!again) this._open(index);
    }

    private _onFieldKeydown(e: KeyboardEvent, index?: number) {
        // Ctrl+Enter belongs to the Node-RED editor, not to this button
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.key) {
            case 'ArrowDown':
            case 'ArrowUp':
                if (this._opened) this._close();
                this._open(index);
                break;
            case 'Delete':
            case 'Backspace':
                if (index !== undefined) this._removeRow(index);
                else if (!this.multiple && this._selected.length > 0) {
                    this.commit('');
                }
                break;
            default:
                return;
        }
        // Node-RED's shortcuts (delete selection, move) must not see these
        e.preventDefault();
        e.stopPropagation();
    }

    private _onSearchInput(e: Event) {
        e.stopPropagation();
        this._search = (e.target as HTMLInputElement).value;
        // the best match is the one Enter should take
        this.updateComplete.then(() => {
            this._list?.activateFirst();
            this._linkSearchToList();
        });
    }

    private _onSearchKeydown(e: KeyboardEvent) {
        if (e.isComposing) return;
        const command = e.ctrlKey || e.metaKey;
        // Ctrl+Enter and the like go on to the Node-RED editor
        if (command && e.key !== 'Home' && e.key !== 'End') return;
        // Escape is the popover's; nothing else may reach Node-RED's shortcuts
        e.stopPropagation();
        switch (e.key) {
            case 'ArrowDown':
                this._move(1);
                break;
            case 'ArrowUp':
                this._move(-1);
                break;
            case 'PageDown':
                this._move(PAGE_SIZE);
                break;
            case 'PageUp':
                this._move(-PAGE_SIZE);
                break;
            case 'Home':
            case 'End':
                // without Ctrl they move the caret
                if (!command) return;
                if (e.key === 'Home') this._list?.activateFirst();
                else this._list?.activateLast();
                this._linkSearchToList();
                break;
            case 'Enter':
                this._list?.selectActive();
                break;
            case 'Tab':
                this._close();
                break;
            default:
                return;
        }
        e.preventDefault();
    }

    private _onOptionSelect(e: CustomEvent<OptionSelectDetail>) {
        e.stopPropagation();
        const { value } = e.detail;
        if (!this.multiple) {
            this._close();
            if (value !== this.value) this.commit(value);
            return;
        }
        const selected = this._selected;
        const index = this._editIndex ?? selected.length;
        // an id is listed once
        if (!selected.includes(value)) {
            const next = [...selected];
            next[index] = value;
            this.commit(next);
        }
        this._close();
    }

    private _onPopoverClose(e: Event) {
        e.stopPropagation();
        // an outside press moves focus on to its target after this
        this._close();
    }

    // A press on the popover's padding or hints must not take focus from search
    private _onPopoverMousedown(e: Event) {
        if (e.composedPath()[0] !== this._searchInput) e.preventDefault();
    }

    // ── Rows ────────────────────────────────────────────────────────────────────

    private async _focusRow(index: number) {
        await this.updateComplete;
        const row = this.renderRoot.querySelector<HTMLButtonElement>(
            `.entry-field[data-index="${index}"]`,
        );
        (row ?? this._field)?.focus({ preventScroll: true });
    }

    private _removeRow(index: number) {
        this._removeAt(index);
        this._focusRow(index);
    }

    private _clear() {
        this._opened = false;
        this.commit('');
        // the button is about to be disabled: keep focus in the control
        this._field.focus({ preventScroll: true });
    }

    private _copyValue() {
        const [id] = this._selected;
        if (!id) return;
        navigator.clipboard.writeText(id).then(() => {
            this._copied = true;
            window.clearTimeout(this._copiedTimeout);
            this._copiedTimeout = window.setTimeout(() => {
                this._copied = false;
            }, 1500);
        });
    }

    // ── Render ──────────────────────────────────────────────────────────────────

    /** The accessible name of the parts the row's label doesn't reach. */
    private get _name(): string {
        return this.label || this.placeholder || t('picker.name');
    }

    private _renderSelection() {
        const [id] = this._selected;
        if (id === undefined) {
            return html`<span class="placeholder">${this.placeholder}</span>`;
        }
        const item = this._itemOf(id);
        const name = item?.label ?? id;
        const detail = this._detailOf(id, item);
        return html`${renderIcon(item?.icon)}<span class="selection"
                ><span class="name">${name}</span>${
                    !detail || detail === name
                        ? nothing
                        : html`<span class="detail">${detail}</span>`
                }${this._renderMissing(id)}</span
            >`;
    }

    private _renderMissing(id: string) {
        return this._isMissing(id)
            ? html`<span class="not-found">${t('picker.notFound')}</span>`
            : nothing;
    }

    private _renderRow(id: string, index: number) {
        const item = this._itemOf(id);
        const name = item?.label ?? id;
        const detail = this._detailOf(id, item);
        const editing = this._opened && this._editIndex === index;
        return html`<div class="entry" title=${this._titleOf(id)}>
            <button
                type="button"
                class="entry-field"
                data-index=${index}
                aria-haspopup="dialog"
                aria-expanded=${editing ? 'true' : 'false'}
                aria-controls="dialog"
                ?disabled=${this.disabled}
                @click=${() => this._onRowClick(index)}
                @keydown=${(e: KeyboardEvent) => this._onFieldKeydown(e, index)}
            >
                ${renderIcon(item?.icon)}<span class="selection"
                    ><span class="name">${name}</span>${
                        !detail || detail === name
                            ? nothing
                            : html`<span class="detail">${detail}</span>`
                    }${this._renderMissing(id)}</span
                >
            </button>
            <button
                type="button"
                class="entry-remove"
                aria-label=${t('picker.remove', { name })}
                title=${t('picker.remove', { name })}
                ?disabled=${this.disabled}
                @click=${() => this._removeRow(index)}
            >
                ${unsafeHTML(FA_ICONS.times)}
            </button>
            <button
                type="button"
                class="entry-arrow"
                tabindex="-1"
                aria-hidden="true"
                ?disabled=${this.disabled}
                @click=${() => this._onRowClick(index)}
            >
                <svg class="arrow" viewBox="0 0 8 8" aria-hidden="true">
                    <path d="M0 2h8L4 7z" />
                </svg>
            </button>
        </div>`;
    }

    /** The row being added, or the button that adds one. */
    private _renderAdd() {
        const adding =
            this._opened && this._editIndex === this._selected.length;
        return adding || this.growing
            ? html`<div class="entry">
                  <button
                      id="control"
                      type="button"
                      class="entry-field"
                      data-index=${this._selected.length}
                      role="combobox"
                      aria-haspopup="dialog"
                      aria-expanded=${adding ? 'true' : 'false'}
                      aria-controls="dialog"
                      aria-label=${this._addLabel}
                      aria-invalid=${this.invalid}
                      aria-required=${this.requiredState}
                      aria-describedby=${this.describedBy}
                      ?disabled=${this.disabled}
                      @click=${this._onFieldClick}
                      @keydown=${(e: KeyboardEvent) => this._onFieldKeydown(e)}
                  >
                      <span class="selection placeholder"
                          >${
                              this.placeholder ||
                              (this.growing ? '' : this._addLabel)
                          }</span
                      >
                  </button>
                  <span class="entry-arrow" aria-hidden="true">
                      <svg class="arrow" viewBox="0 0 8 8">
                          <path d="M0 2h8L4 7z" />
                      </svg>
                  </span>
              </div>`
            : html`<button
                  id="control"
                  type="button"
                  class="add"
                  aria-haspopup="dialog"
                  aria-expanded="false"
                  aria-controls="dialog"
                  aria-invalid=${this.invalid}
                  aria-required=${this.requiredState}
                  aria-describedby=${this.describedBy}
                  ?disabled=${this.disabled}
                  @click=${this._onFieldClick}
                  @keydown=${(e: KeyboardEvent) => this._onFieldKeydown(e)}
              >
                  <span class="add-plus" aria-hidden="true">+</span>
                  ${this._addLabel}
              </button>`;
    }

    private _renderRows() {
        return html`<div class="entries" role="group" aria-label=${this._name}>
            ${repeat(
                this._selected,
                (id, index) => `${index}:${id}`,
                (id, index) => this._renderRow(id, index),
            )}${this._renderAdd()}
        </div>`;
    }

    private _renderCopyButton() {
        const label = t('picker.copy');
        return html`<button
            type="button"
            class="copy ${this._copied ? 'copied' : ''}"
            title=${label}
            aria-label=${label}
            ?disabled=${this._selected.length === 0}
            @click=${this._copyValue}
        >
            ${unsafeHTML(this._copied ? FA_ICONS.check : FA_ICONS.copy)}
        </button>`;
    }

    private _renderClearButton() {
        const label = t('picker.clear');
        return html`<button
            type="button"
            class="clear"
            title=${label}
            aria-label=${label}
            ?disabled=${this.disabled || this._selected.length === 0}
            @click=${this._clear}
        >
            ${unsafeHTML(FA_ICONS.times)}
        </button>`;
    }

    private _renderPickerBody() {
        return html`<div class="search">
                <input
                    type="text"
                    role="combobox"
                    aria-label=${t('picker.search')}
                    placeholder=${t('picker.search')}
                    aria-autocomplete="list"
                    aria-expanded="true"
                    autocomplete="off"
                    spellcheck="false"
                    .value=${this._search}
                    @input=${this._onSearchInput}
                    @keydown=${this._onSearchKeydown}
                />
            </div>
            <ha-ws-listbox
                virtual-focus
                two-line
                row-height=${ROW_HEIGHT}
                label=${this._name}
                value=${this._pickedId ?? ''}
                .items=${this._rows}
                @option-select=${this._onOptionSelect}
            ></ha-ws-listbox>
            ${
                this._rows.length === 0
                    ? html`<div class="empty">${t('picker.empty')}</div>`
                    : nothing
            }
            <div class="sr-only" role="status">
                ${t('picker.results', { count: this._matchCount })}
            </div>`;
    }

    private _renderField() {
        return html`<div class="input-row">
            <button
                id="control"
                type="button"
                class="field"
                role="combobox"
                title=${
                    this._selected.length
                        ? this._titleOf(this._selected[0])
                        : nothing
                }
                aria-haspopup="dialog"
                aria-expanded=${this._opened ? 'true' : 'false'}
                aria-controls="dialog"
                aria-labelledby=${this.label ? 'label' : nothing}
                aria-label=${this.label ? nothing : this._name}
                aria-describedby=${this.describedBy}
                aria-invalid=${this.invalid}
                aria-required=${this.requiredState}
                ?disabled=${this.disabled}
                @click=${this._onFieldClick}
                @keydown=${this._onFieldKeydown}
            >
                ${this._renderSelection()}<svg
                    class="arrow"
                    viewBox="0 0 8 8"
                    aria-hidden="true"
                >
                    <path d="M0 2h8L4 7z" />
                </svg>
            </button>
            ${this.clearable ? this._renderClearButton() : nothing}
            ${this._renderCopyButton()}
        </div>`;
    }

    protected renderControl() {
        return html`${this.multiple ? this._renderRows() : this._renderField()}
            <ha-ws-anchored-popover
                id="dialog"
                role="dialog"
                aria-label=${this._name}
                .open=${this._opened}
                @popover-close=${this._onPopoverClose}
                @mousedown=${this._onPopoverMousedown}
            >
                ${this._opened ? this._renderPickerBody() : nothing}
            </ha-ws-anchored-popover>
            ${
                // the host warns when the server has sent nothing
                !this._awaitingData && this._offered.length === 0
                    ? html`<div class="status">${t('picker.empty')}</div>`
                    : nothing
            }`;
    }
}

export function sameItems(a?: HaSelectorItem[], b?: HaSelectorItem[]): boolean {
    if (!a || !b) return a === b;
    return (
        a.length === b.length &&
        a.every(
            (item, i) =>
                item.value === b[i].value &&
                item.label === b[i].label &&
                item.description === b[i].description &&
                item.icon === b[i].icon,
        )
    );
}
