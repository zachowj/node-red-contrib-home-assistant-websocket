import '../AnchoredPopover/AnchoredPopover.js';
import '../NRListbox/NRListbox.js';

import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { styleMap } from 'lit/directives/style-map.js';

import { defineElement } from '../../utils/define-element.js';
import { titleWhenCut } from '../../utils/title-when-cut.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import type { AnchoredPopover } from '../AnchoredPopover/AnchoredPopover.js';
import type {
    ListboxItem,
    NRListbox,
    OptionSelectDetail,
} from '../NRListbox/NRListbox.js';

const SEARCH_DEBOUNCE_MS = 100;
const PAGE = 10;
// Widest the list grows past the field to show long suggestions
const MAX_LIST_WIDTH = 450;

export type ComboboxSearch = (
    query: string,
) => ListboxItem[] | Promise<ListboxItem[]>;

/**
 * Inline combobox: a text input with suggestions, where any text is a valid
 * value. `value` is the committed text; it changes when the user picks a
 * suggestion, presses Enter, or leaves the field, not on every keystroke.
 *
 * ArrowDown opens the list or moves, ArrowUp moves, PageUp/PageDown move by
 * ten. Escape closes the list, then puts the committed text back. Focus stays
 * in the input throughout.
 *
 * A search that throws or rejects says so below the field, in place of the
 * list. The text still commits, and opening the list or typing searches again.
 *
 * Parts: `input`, and `chevron` when shown.
 *
 * @fires value-changed - `{value}` when the user commits another value
 */
export class NRCombobox extends ValueElementMixin(LitElement) {
    static override shadowRootOptions: ShadowRootInit = {
        ...LitElement.shadowRootOptions,
        delegatesFocus: true,
    };

    static override styles = css`
        :host {
            display: flex;
            min-width: 0;
        }

        input {
            box-sizing: border-box;
            flex: 1;
            min-width: 0;
            margin: 0;
            padding: 6px 8px;
            border: none;
            outline: none;
            background: transparent;
            color: inherit;
            font: inherit;
        }

        input:disabled {
            cursor: not-allowed;
        }

        .chevron {
            display: flex;
            flex: none;
            align-items: center;
            justify-content: center;
            width: 24px;
            padding: 0;
            border: none;
            background: transparent;
            color: inherit;
            opacity: 0.7;
            cursor: pointer;
        }

        .chevron svg {
            width: 8px;
            height: 8px;
            fill: currentcolor;
        }

        :host([disabled]) .chevron {
            cursor: not-allowed;
        }

        .failed {
            display: block;
            padding: 6px 8px;
            color: var(--nrwc-text-color-error, #ad1625);
        }

        .sr-only {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
    `;

    /**
     * Suggestions for the typed text; unset, there are none. Assigning another
     * function fills an open list again.
     */
    @property({ attribute: false }) search?: ComboboxSearch;
    /**
     * The value for typed text, such as the id of a suggestion typed by name.
     * Unset, the text is the value.
     */
    @property({ attribute: false }) resolve?: (text: string) => string;
    /**
     * Opening the list shows every suggestion, not only those that match the
     * committed text. Typing filters it as always.
     */
    @property({ type: Boolean }) unfiltered = false;
    @property() placeholder = '';
    /** Accessible name of the control, already translated. */
    @property() label = '';
    /** Accessible description of the control, already translated. */
    @property() description = '';
    @property({ type: Boolean, reflect: true }) disabled = false;
    @property({ type: Boolean }) invalid = false;
    @property({ type: Boolean }) required = false;
    /** Shows a chevron that opens the list; set it when there is a list. */
    @property({ type: Boolean }) chevron = false;

    /** What the user has typed and not yet committed. */
    @state() private _draft: string | null = null;
    @state() private _open = false;
    /** The list shows what the current text matches. */
    @state() private _answered = false;
    @state() private _items: ListboxItem[] = [];
    /** The last search threw or rejected. */
    @state() private _failed = false;
    @state() private _activeId = '';

    @query('input') private _input!: HTMLInputElement;
    @query('ha-ws-anchored-popover') private _popover!: AnchoredPopover;
    @query('ha-ws-listbox') private _list!: NRListbox;

    private _searchTimer = 0;
    // only the newest search may fill the list
    private _searchNumber = 0;

    private get _expanded(): boolean {
        return this._open && this._items.length > 0;
    }

    private get _text(): string {
        return this._draft ?? String(this.value);
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._close();
    }

    protected override willUpdate(changed: PropertyValues): void {
        // a value set from outside replaces whatever was being typed
        if (changed.has('_value')) this._draft = null;
        if (changed.has('disabled') && this.disabled) this._close();
        if (changed.has('search') && this._open) this._query();
    }

    protected override firstUpdated(): void {
        // the host, so a press on the chevron is not outside the list
        this._popover.anchor = this;
    }

    protected override updated(): void {
        this._syncActive();
    }

    private async _syncActive(): Promise<void> {
        await this._list?.updateComplete;
        const id = this._expanded ? (this._list?.activeDescendantId ?? '') : '';
        if (id !== this._activeId) this._activeId = id;
    }

    private _close(): void {
        window.clearTimeout(this._searchTimer);
        this._searchNumber++;
        this._open = false;
        this._answered = false;
        this._failed = false;
        this._items = [];
    }

    private _show(delay = 0): void {
        if (this.disabled || !this.search) return;
        this._open = true;
        this._answered = false;
        this._query(delay);
    }

    /** The text to search for: none if the list opens unfiltered. */
    private get _queryText(): string {
        return this.unfiltered && this._draft === null ? '' : this._text;
    }

    /** What the user typed, as a value; untouched, the value as it is. */
    private _typedValue(): string {
        if (this._draft === null) return String(this.value);
        return this.resolve?.(this._draft) ?? this._draft;
    }

    private _query(delay = 0): void {
        window.clearTimeout(this._searchTimer);
        const number = ++this._searchNumber;
        this._searchTimer = window.setTimeout(async () => {
            let items: ListboxItem[] = [];
            let failed = false;
            try {
                items = (await this.search?.(this._queryText)) ?? [];
            } catch {
                // the text still commits
                failed = true;
            }
            if (number !== this._searchNumber) return;
            this._items = items;
            this._failed = failed;
            this._answered = true;
        }, delay);
    }

    private _commit(text = this._typedValue()): void {
        this._draft = null;
        this._close();
        if (text === String(this.value)) return;
        this.value = text;
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: text },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _move(delta: 1 | -1, steps = 1): void {
        for (let i = 0; i < steps; i++) this._list.moveActive(delta);
        this._syncActive();
    }

    // pressing outside the list closes it before the click lands, so what the
    // press found is what the click toggles
    private _listWasOpen = false;

    private _onChevronMousedown(e: Event): void {
        e.preventDefault();
        this._listWasOpen = this._expanded;
    }

    private _onChevronClick(): void {
        if (this._listWasOpen) {
            this._close();
        } else {
            this._input.focus();
            this._show();
        }
    }

    private _onInput(): void {
        this._draft = this._input.value;
        // Enter commits what was typed until the user highlights an option
        if (this._list) this._list.activeIndex = -1;
        this._show(SEARCH_DEBOUNCE_MS);
    }

    private _onKeydown(e: KeyboardEvent): void {
        if (e.isComposing) return;
        if (e.key === 'Enter') {
            const active = this._expanded
                ? this._items[this._list.activeIndex]
                : undefined;
            // Ctrl+Enter is the editor's Done: commit first and let it through
            if (e.ctrlKey || e.metaKey) {
                this._commit();
                return;
            }
            if (this._expanded) e.preventDefault();
            this._commit(active?.value);
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                if (this._expanded) this._move(1);
                else this._show();
                break;
            case 'ArrowUp':
                if (!this._expanded) return;
                e.preventDefault();
                this._move(-1);
                break;
            case 'PageDown':
            case 'PageUp':
                if (!this._expanded) return;
                e.preventDefault();
                this._move(e.key === 'PageDown' ? 1 : -1, PAGE);
                break;
            case 'Tab':
                this._commit();
                break;
            case 'Escape':
                // an open popover takes Escape itself, before it gets here
                if (this._expanded) this._close();
                else if (
                    this._draft !== null &&
                    this._draft !== String(this.value)
                ) {
                    this._draft = null;
                    this._close();
                } else {
                    // nothing left to undo: the tray's Escape
                    return;
                }
                e.preventDefault();
                e.stopPropagation();
                break;
        }
    }

    private _onOptionSelect(e: CustomEvent<OptionSelectDetail>): void {
        e.stopPropagation();
        this._commit(e.detail.value);
    }

    private _onPopoverClose(e: Event): void {
        e.stopPropagation();
        this._close();
    }

    // The list is virtualized, so its rows give it no width of their own
    private get _listMinWidth(): string {
        const longest = this._items.reduce(
            (max, i) =>
                Math.max(max, i.label.length + (i.description?.length ?? 0)),
            0,
        );
        // the extra is the row's padding, the description's gap and a scrollbar
        return `min(calc(${longest}ch + 48px), ${MAX_LIST_WIDTH}px, calc(100vw - 16px))`;
    }

    override render() {
        const expanded = this._expanded;
        const failed = this._failed ? t('combobox.failed') : '';
        return html`<input
                part="input"
                type="text"
                role="combobox"
                autocomplete="off"
                aria-autocomplete="list"
                aria-expanded=${expanded ? 'true' : 'false'}
                aria-controls=${(expanded && this._list?.listboxId) || nothing}
                aria-activedescendant=${this._activeId || nothing}
                aria-label=${this.label || nothing}
                aria-describedby=${this.description ? 'description' : nothing}
                aria-invalid=${this.invalid ? 'true' : nothing}
                aria-required=${this.required ? 'true' : nothing}
                .value=${live(this._text)}
                placeholder=${this.placeholder}
                ?disabled=${this.disabled}
                @input=${this._onInput}
                @keydown=${this._onKeydown}
                @click=${() => this._show()}
                @blur=${() => this._commit()}
                @pointerenter=${titleWhenCut(this._text)}
            />
            ${
                this.chevron
                    ? html`<span
                          class="chevron"
                          part="chevron"
                          aria-hidden="true"
                          @mousedown=${this._onChevronMousedown}
                          @click=${this._onChevronClick}
                      >
                          <svg viewBox="0 0 8 8">
                              <path d="M0 2h8L4 7z" />
                          </svg>
                      </span>`
                    : nothing
            }
            ${
                this.description
                    ? html`<span class="sr-only" id="description"
                          >${this.description}</span
                      >`
                    : nothing
            }
            <span class="sr-only" role="status"
                >${this._answered ? failed || t('common.results', { count: this._items.length }) : nothing}</span
            >
            <ha-ws-anchored-popover
                .open=${expanded || this._failed}
                style=${styleMap({ minWidth: this._listMinWidth })}
                @popover-close=${this._onPopoverClose}
            >
                <ha-ws-listbox
                    virtual-focus
                    label=${this.label || nothing}
                    value=${String(this.value)}
                    .items=${this._items}
                    @option-select=${this._onOptionSelect}
                ></ha-ws-listbox>
                ${
                    failed
                        ? // the status above announces it
                          html`<span class="failed" aria-hidden="true"
                              >${failed}</span
                          >`
                        : nothing
                }
            </ha-ws-anchored-popover>`;
    }
}

defineElement('ha-ws-combobox', NRCombobox);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-combobox': NRCombobox;
    }
}
