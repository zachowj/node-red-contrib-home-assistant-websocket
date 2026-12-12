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

import { filterItems } from '../../utils/filter-items.js';
import { ICON_STYLES, injectIconStylesheets } from '../../utils/icons.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';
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
}

/**
 * Data source configuration for HaRegistrySelector.
 *
 * Priority order (highest → lowest):
 *   1. `items` property — direct array injection.
 *   2. `globalVar` — name of a `window.*` property (dot-notation supported,
 *      e.g. `"homeAssistant.entities"`). Populated externally by a websocket
 *      or Node-RED node.
 *   3. `apiUrl` — HTTP endpoint fetched with `credentials: 'include'`.
 *
 * Re-fetch/re-read at any time by calling `.refresh()` on the element.
 *
 * The element also listens for the document event `ha-registry-updated` with
 * `detail.type` matching the element's `registryType` property so that
 * websocket consumers can push updates without polling.
 */

/**
 * Abstract base class for Home Assistant registry selectors: a lib form row
 * holding a picker. The field shows the chosen item's name and id and opens a
 * popover with a search input and the list. A value that isn't among the items
 * is kept and shown as it is; typed text becomes a value only through the
 * "Use …" row.
 *
 * `value` is the selected id. What is set is what reads back, until the user
 * changes it. With `multiple` it is an array of ids, shown as chips; the list stays
 * open to add or take away more.
 *
 * Field: Enter, Space, ArrowUp/ArrowDown or a click open the picker;
 * Delete/Backspace clears (when multiple, removes the last chip). Search:
 * arrows, PageUp/PageDown and Ctrl+Home/End move, Enter picks, Escape and Tab
 * close and return focus to the field, Backspace in an empty search removes the
 * last chip. Chips: ArrowLeft/ArrowRight move, Delete/Backspace removes.
 *
 * Subclasses implement `_transformItems` and set `registryType`, which filters
 * the `ha-registry-updated` document events.
 *
 * @fires value-changed - `{value}` on a user's pick or removal only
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

    /** Shown when nothing is selected. */
    @property() placeholder = '';

    @property({ type: Boolean, reflect: true }) disabled = false;

    /** Label above the control, for places too narrow for a label column. */
    @property({ type: Boolean, reflect: true }) stacked = false;

    /**
     * Directly inject items — takes priority over globalVar and apiUrl.
     * Setting this clears any previously fetched data.
     */
    @property({ type: Array })
    set items(v: HaSelectorItem[] | undefined) {
        const old = this._manualItems;
        this._manualItems = v ?? null;
        if (old !== this._manualItems) this.requestUpdate('items', old);
        if (this._manualItems) this._resolvedItems = this._manualItems;
    }

    get items(): HaSelectorItem[] | undefined {
        return this._manualItems ?? undefined;
    }

    /**
     * `window` property name to read from, e.g. `"__haEntities"`.
     * Dot-notation is supported: `"homeAssistant.states"`.
     */
    @property({ type: String, attribute: 'global-var' }) globalVar: string = '';

    /** HTTP endpoint to fall back to when no items/globalVar is available. */
    @property({ type: String, attribute: 'api-url' }) apiUrl: string = '';

    /**
     * Registry type identifier, e.g. `"entity"`, `"area"`, `"floor"`.
     * Used to filter `ha-registry-updated` document events.
     * Subclasses should set this as a class-level default.
     */
    @property({ type: String }) registryType: string = '';

    // ── Internal state ──────────────────────────────────────────────────────────

    @state() protected _resolvedItems: HaSelectorItem[] = [];
    @state() protected _loading: boolean = false;
    @state() protected _loadError: string | null = null;
    @state() private _opened = false;
    @state() private _search = '';
    @state() private _copied = false;
    /** The chip that is the tab stop. */
    @state() private _tabStopChip = 0;

    @query('#control') private _field!: HTMLButtonElement;
    @query('ha-ws-anchored-popover') private _popover!: AnchoredPopover;
    @query('.search input') private _searchInput?: HTMLInputElement;
    @query('ha-ws-listbox') private _list?: NRListbox;

    private _manualItems: HaSelectorItem[] | null = null;
    private _boundRegistryUpdated!: (e: Event) => void;
    private _copiedTimeout = 0;
    // what the list shows, built once per update
    private _rows: ListboxItem[] = [];
    private _matchCount = 0;

    // ── Abstract contract ───────────────────────────────────────────────────────

    /**
     * Transform raw data from globalVar or apiUrl into HaSelectorItem[].
     * Implementations should be defensive — raw data comes from external sources.
     */
    protected abstract _transformItems(rawData: unknown[]): HaSelectorItem[];

    /**
     * Narrow the offered items (from any source) before search filtering. Runs
     * on every update, so subclasses can filter on their own reactive
     * properties. Default: all items.
     */
    protected _visibleItems(items: HaSelectorItem[]): HaSelectorItem[] {
        return items;
    }

    /** The field, where `delegatesFocus` would pick the first chip. */
    override focus(options?: FocusOptions) {
        if (this._field) this._field.focus(options);
        else super.focus(options);
    }

    // ── Lifecycle ───────────────────────────────────────────────────────────────

    connectedCallback() {
        super.connectedCallback();
        this._boundRegistryUpdated = this._onRegistryUpdated.bind(this);
        document.addEventListener(
            'ha-registry-updated',
            this._boundRegistryUpdated,
        );
        if (!this._manualItems) this._loadItems();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener(
            'ha-registry-updated',
            this._boundRegistryUpdated,
        );
        window.clearTimeout(this._copiedTimeout);
        this._opened = false;
    }

    protected override willUpdate() {
        if (this.disabled) this._opened = false;
        this._tabStopChip = Math.max(
            0,
            Math.min(this._tabStopChip, this._selected.length - 1),
        );
        if (this._opened) this._rows = this._buildRows();
    }

    protected override firstUpdated() {
        // the popover is anchored to the field, which exists only now
        this._popover.anchor = this._field;
        if (this.shadowRoot) injectIconStylesheets(this.shadowRoot);
    }

    protected override updated(changed: PropertyValues) {
        // If globalVar or apiUrl changed, reload
        if (
            (changed.has('globalVar') || changed.has('apiUrl')) &&
            !this._manualItems
        ) {
            this._loadItems();
        }
        const list = this._list;
        if (!list) return;
        // new items can take the active row away
        if (list.activeIndex < 0) list.activateFirst();
        this._linkSearchToList();
    }

    // ── Public methods ──────────────────────────────────────────────────────────

    /**
     * Reload items from globalVar or apiUrl.
     * No-op when items were injected directly via the `items` property.
     */
    refresh(): void {
        if (this._manualItems) return;
        this._loadItems();
    }

    // ── Data ────────────────────────────────────────────────────────────────────

    private _onRegistryUpdated(e: Event) {
        const evt = e as CustomEvent<{ type?: string; data?: unknown[] }>;
        if (evt.detail?.type && evt.detail.type !== this.registryType) return;
        if (Array.isArray(evt.detail?.data)) {
            this._resolvedItems = this._transformItems(evt.detail.data);
        } else {
            this._loadItems();
        }
    }

    private async _loadItems(): Promise<void> {
        this._loadError = null;

        // 1. Global variable
        if (this.globalVar) {
            const data = this._readGlobalVar(this.globalVar);
            if (Array.isArray(data) && data.length > 0) {
                this._resolvedItems = this._transformItems(data);
                return;
            }
        }

        // 2. HTTP endpoint
        if (this.apiUrl) {
            this._loading = true;
            try {
                const res = await fetch(this.apiUrl, {
                    credentials: 'include',
                });
                if (!res.ok)
                    throw new Error(`HTTP ${res.status}: ${res.statusText}`);
                const json: unknown = await res.json();
                this._resolvedItems = this._transformItems(
                    Array.isArray(json) ? json : [],
                );
            } catch (err) {
                this._loadError = (err as Error).message;
                this._resolvedItems = [];
            } finally {
                this._loading = false;
            }
        }
    }

    /**
     * Read a dot-notation path from `window`, e.g. `"homeAssistant.entities"`.
     */
    private _readGlobalVar(path: string): unknown {
        const parts = path.split('.');
        let cursor: unknown = window;
        for (const part of parts) {
            if (cursor == null || typeof cursor !== 'object') return undefined;
            cursor = (cursor as Record<string, unknown>)[part];
        }
        return cursor;
    }

    private get _offered(): HaSelectorItem[] {
        return this._visibleItems(this._manualItems ?? this._resolvedItems);
    }

    /** The matching items, then a "Use …" row for text that is no item's id. */
    private _buildRows(): ListboxItem[] {
        const offered = this._offered;
        const matches = filterItems(offered, this._search).map(
            ({ value, label, description }) => ({
                value,
                label,
                description: description === label ? undefined : description,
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
        return [
            ...matches,
            { value: typed, label: t('picker.use', { value: typed }) },
        ];
    }

    // ── Value ───────────────────────────────────────────────────────────────────

    private get _selected(): string[] {
        const value: unknown = this.value;
        if (Array.isArray(value)) return value.map(String);
        if (value === '' || value === null || value === undefined) return [];
        return [String(value)];
    }

    /** A selected id's name. Looks past `_visibleItems`: it may hide it. */
    private _nameOf(id: string): string {
        const items = this._manualItems ?? this._resolvedItems;
        return items.find((item) => item.value === id)?.label ?? id;
    }

    private _commit(value: string | string[]) {
        this.value = value;
        this.emitValueChanged(value);
    }

    private _removeAt(index: number) {
        this._commit(this._selected.filter((_, i) => i !== index));
    }

    private _removeLast() {
        const count = this._selected.length;
        if (count > 0) this._removeAt(count - 1);
    }

    // ── Picker ──────────────────────────────────────────────────────────────────

    private async _open(): Promise<void> {
        if (this._opened || this.disabled) return;
        this._search = '';
        this._opened = true;
        await this.updateComplete;
        await this._popover.updateComplete;
        const list = this._list;
        if (!this._opened || !list) return;
        const current = this.multiple
            ? -1
            : this._rows.findIndex((row) => row.value === this._selected[0]);
        if (current >= 0) list.activeIndex = current;
        else list.activateFirst();
        this._linkSearchToList();
        this._searchInput?.focus({ preventScroll: true });
    }

    private _close(): void {
        this._opened = false;
        this._field.focus({ preventScroll: true });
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

    private _onFieldKeydown(e: KeyboardEvent) {
        // Ctrl+Enter belongs to the Node-RED editor, not to this button
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.key) {
            case 'ArrowDown':
            case 'ArrowUp':
                this._open();
                break;
            case 'Delete':
            case 'Backspace':
                if (this.multiple) this._removeLast();
                else if (this._selected.length > 0) this._commit('');
                break;
            case 'ArrowLeft':
                if (!this.multiple || this._selected.length === 0) return;
                this._focusChip(this._selected.length - 1);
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
            case 'Backspace':
                if (!this.multiple || this._search !== '') return;
                this._removeLast();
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
            if (value !== this.value) this._commit(value);
            return;
        }
        const selected = this._selected;
        this._commit(
            selected.includes(value)
                ? selected.filter((id) => id !== value)
                : [...selected, value],
        );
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

    // ── Chips ───────────────────────────────────────────────────────────────────

    private async _focusChip(index: number) {
        this._tabStopChip = index;
        await this.updateComplete;
        const chips =
            this.renderRoot.querySelectorAll<HTMLButtonElement>('.chip-remove');
        if (chips.length === 0) this._field.focus();
        else chips[Math.min(index, chips.length - 1)].focus();
    }

    private _onChipKeydown(e: KeyboardEvent, index: number) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.key) {
            case 'ArrowLeft':
                this._focusChip(Math.max(0, index - 1));
                break;
            case 'ArrowRight':
                if (index < this._selected.length - 1) {
                    this._focusChip(index + 1);
                } else this._field.focus();
                break;
            case 'Delete':
            case 'Backspace':
                this._removeAt(index);
                this._focusChip(index);
                break;
            default:
                return;
        }
        e.preventDefault();
        e.stopPropagation();
    }

    private _onChipClick(index: number) {
        this._removeAt(index);
        this._focusChip(index);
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
        const [id] = this.multiple ? [] : this._selected;
        if (id === undefined) {
            const empty = this.multiple ? t('common.add') : '';
            return html`<span class="placeholder"
                >${
                    this._loading
                        ? t('picker.loading')
                        : this.placeholder || empty
                }</span
            >`;
        }
        const name = this._nameOf(id);
        return html`<span class="selection"
            ><span class="name">${name}</span>${
                name === id ? nothing : html`<span class="id">${id}</span>`
            }</span
        >`;
    }

    private _renderChips() {
        return html`<div class="chips" role="group" aria-label=${this._name}>
            ${repeat(
                this._selected,
                (id) => id,
                (id, index) => {
                    const name = this._nameOf(id);
                    return html`<span class="chip" title=${id}
                        ><span class="chip-label">${name}</span
                        ><button
                            type="button"
                            class="chip-remove"
                            tabindex=${index === this._tabStopChip ? '0' : '-1'}
                            aria-label=${t('picker.remove', { name })}
                            ?disabled=${this.disabled}
                            @click=${() => this._onChipClick(index)}
                            @focus=${() => (this._tabStopChip = index)}
                            @keydown=${(e: KeyboardEvent) =>
                                this._onChipKeydown(e, index)}
                        >
                            ×
                        </button></span
                    >`;
                },
            )}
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
            <i
                class="fa ${this._copied ? 'fa-check' : 'fa-copy'}"
                aria-hidden="true"
            ></i>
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
                value=${this.multiple ? '' : (this._selected[0] ?? '')}
                .selectedValues=${this.multiple ? this._selected : undefined}
                .items=${this._rows}
                @option-select=${this._onOptionSelect}
            ></ha-ws-listbox>
            ${
                this._rows.length === 0
                    ? html`<div class="empty">
                          ${t(this._loading ? 'picker.loading' : 'picker.empty')}
                      </div>`
                    : nothing
            }
            <div class="sr-only" role="status">
                ${t('picker.results', { count: this._matchCount })}
            </div>`;
    }

    protected renderControl() {
        return html`${this.multiple ? this._renderChips() : nothing}
            <div class="input-row">
                <button
                    id="control"
                    type="button"
                    class="field"
                    role="combobox"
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
                ${this.multiple ? nothing : this._renderCopyButton()}
            </div>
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
                this._loadError
                    ? html`<div class="load-error">${this._loadError}</div>`
                    : nothing
            }
            ${
                !this._loadError && !this._loading && this._offered.length === 0
                    ? html`<div class="status">${t('picker.empty')}</div>`
                    : nothing
            }`;
    }
}
