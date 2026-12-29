import '../AnchoredPopover/AnchoredPopover.js';
import '../NRListbox/NRListbox.js';

import {
    css,
    html,
    LitElement,
    nothing,
    type PropertyValues,
    unsafeCSS,
} from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';

import { defineElement } from '../../utils/define-element.js';
import { ICON_STYLES, isSvgIcon, renderIcon } from '../../utils/icons.js';
import { titleWhenCut } from '../../utils/title-when-cut.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import type { AnchoredPopover } from '../AnchoredPopover/AnchoredPopover.js';
import type { NRListbox, OptionSelectDetail } from '../NRListbox/NRListbox.js';

export interface NRSelectItem {
    value: string;
    label: string;
    /** An inline SVG string, e.g. from `FA_ICONS`; anything else is ignored. */
    icon?: string;
}

/**
 * Select-only combobox for a fixed set of options: a button that opens a
 * listbox in a popover.
 *
 * An item with an SVG `icon` shows only the icon on the button (its label stays
 * the accessible name), or both with `showLabel`, and both in the list. A `value` that is not among the
 * items is kept and shown as it is.
 *
 * Enter, Space, ArrowUp/ArrowDown or a click open it. Inside, arrows, Home,
 * End and type-ahead move; Enter or Space selects. Escape and Tab close it.
 * Focus returns to the button.
 *
 * Parts: `button`, `arrow`.
 *
 * @fires value-changed - `{value}` when the user picks another option
 */
export class NRSelect extends ValueElementMixin(LitElement) {
    static override shadowRootOptions: ShadowRootInit = {
        ...LitElement.shadowRootOptions,
        delegatesFocus: true,
    };

    static override styles = [
        unsafeCSS(ICON_STYLES),
        css`
            :host {
                display: inline-flex;
                min-width: 0;
                color: var(
                    --nrwc-text-color,
                    var(--red-ui-form-text-color, #555)
                );
                font-family: var(--nrwc-font-family, inherit);
                font-size: var(--nrwc-font-size, 14px);
            }

            :host([hidden]) {
                display: none;
            }

            button {
                box-sizing: border-box;
                display: inline-flex;
                flex: 1;
                align-items: center;
                gap: 6px;
                min-width: 0;
                min-height: 34px;
                margin: 0;
                padding: 0 8px;
                border: 1px solid
                    var(
                        --nrwc-border-color,
                        var(--red-ui-form-input-border-color, #ccc)
                    );
                border-radius: 4px;
                background: var(
                    --nrwc-input-background,
                    var(--red-ui-form-input-background, #fff)
                );
                color: inherit;
                font: inherit;
                text-align: start;
                cursor: pointer;
            }

            button:hover:not(:disabled) {
                background: var(
                    --nrwc-background-hover,
                    var(--red-ui-secondary-background-hover, #e6e6e6)
                );
            }

            button:focus-visible {
                outline: 1px solid
                    var(
                        --nrwc-focus-ring-color,
                        var(--red-ui-form-input-focus-color, #5596e6)
                    );
                outline-offset: -1px;
            }

            button:disabled {
                opacity: 0.6;
                cursor: default;
            }

            .value {
                display: inline-flex;
                flex: 1;
                align-items: center;
                overflow: hidden;
                white-space: nowrap;
                text-overflow: ellipsis;
            }

            /* a label alone can end in an ellipsis; a flex box can't */
            .value.text {
                display: block;
            }

            .text {
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            .value .nrwc-icon {
                margin-inline-end: 6px;
            }

            .value .nrwc-icon:has(+ .sr-only) {
                margin: 0;
            }

            .arrow {
                flex: none;
                width: 8px;
                height: 8px;
                fill: currentcolor;
                opacity: 0.7;
            }

            :host([arrow-side='left']) .arrow {
                order: -1;
            }

            :host([hide-arrow]) .arrow {
                display: none;
            }

            .sr-only {
                position: absolute;
                width: 1px;
                height: 1px;
                overflow: hidden;
                clip-path: inset(50%);
                white-space: nowrap;
            }
        `,
    ];

    @property({ attribute: false }) items: NRSelectItem[] = [];
    /** Accessible name of the control, already translated. */
    @property() label = '';
    /** Read after the name, such as an error: ids can't reach the button. */
    @property() description = '';
    @property({ type: Boolean, reflect: true }) disabled = false;
    @property({ type: Boolean, reflect: true }) opened = false;
    @property({ type: Boolean }) invalid = false;
    @property({ type: Boolean }) required = false;
    @property({ reflect: true, attribute: 'arrow-side' })
    arrowSide: 'left' | 'right' = 'right';

    @property({ type: Boolean, reflect: true, attribute: 'hide-arrow' })
    hideArrow = false;

    /**
     * Show the label beside the icon on the button too, and line up the list's
     * items without an icon with those that have one.
     */
    @property({ type: Boolean, attribute: 'show-label' }) showLabel = false;

    @state() private _listId = '';
    @query('button') private _button!: HTMLButtonElement;
    @query('ha-ws-anchored-popover') private _popover!: AnchoredPopover;

    private get _selected(): NRSelectItem | undefined {
        return this.items.find((item) => item.value === this.value);
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (changed.has('disabled') && this.disabled) this.opened = false;
    }

    protected override firstUpdated(): void {
        // the popover is anchored to the button, which exists only now
        this._popover.anchor = this._button;
    }

    protected override updated(changed: PropertyValues<this>): void {
        if (changed.has('opened') && this.opened) this._focusList();
    }

    private async _focusList(): Promise<void> {
        await this._popover.updateComplete;
        const list = this.renderRoot.querySelector<NRListbox>('ha-ws-listbox');
        if (!list) return;
        await list.updateComplete;
        if (!this.opened) return;
        this._listId = list.listboxId;
        list.focus();
    }

    private _open(): void {
        if (!this.disabled && this.items.length > 0) this.opened = true;
    }

    private _close(): void {
        this.opened = false;
        this._button.focus({ preventScroll: true });
    }

    private _onClick(): void {
        if (this.opened) this._close();
        else this._open();
    }

    private _onButtonKeydown(e: KeyboardEvent): void {
        // Ctrl+Enter belongs to the Node-RED editor, not to this button
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            this._open();
        }
    }

    // Escape is the popover's
    private _onListKeydown(e: KeyboardEvent): void {
        if (e.key !== 'Tab') return;
        e.preventDefault();
        this._close();
    }

    private _onOptionSelect(e: CustomEvent<OptionSelectDetail>): void {
        e.stopPropagation();
        const { value } = e.detail;
        this._close();
        if (value === this.value) return;
        this.value = value;
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _onPopoverClose(e: Event): void {
        e.stopPropagation();
        // an outside press moves focus on to its target after this
        this._close();
    }

    private _renderValue() {
        const item = this._selected;
        // only an SVG icon can stand in for the label
        if (!item || !isSvgIcon(item.icon)) {
            const text = item?.label ?? this.value;
            return html`<span
                class="value text"
                @pointerenter=${titleWhenCut(text)}
                >${text}</span
            >`;
        }
        return html`<span class="value"
            >${renderIcon(item.icon)}<span
                class=${this.showLabel ? 'text' : 'sr-only'}
                @pointerenter=${titleWhenCut(item.label)}
                >${item.label}</span
            ></span
        >`;
    }

    override render() {
        const text = this._selected?.label ?? this.value;
        // room for the longest label: the virtualized rows can't size the popup
        const longest = Math.max(0, ...this.items.map((i) => i.label.length));
        return html`<button
                type="button"
                part="button"
                aria-haspopup="listbox"
                aria-expanded=${this.opened ? 'true' : 'false'}
                aria-controls=${(this.opened && this._listId) || nothing}
                aria-label=${this.label ? `${this.label}: ${text}` : nothing}
                aria-description=${this.description || nothing}
                aria-invalid=${this.invalid ? 'true' : nothing}
                aria-required=${this.required ? 'true' : nothing}
                ?disabled=${this.disabled}
                @click=${this._onClick}
                @keydown=${this._onButtonKeydown}
            >
                ${this._renderValue()}<svg
                    class="arrow"
                    part="arrow"
                    viewBox="0 0 8 8"
                    aria-hidden="true"
                >
                    <path d="M0 2h8L4 7z" />
                </svg>
            </button>
            <ha-ws-anchored-popover
                .open=${this.opened}
                style=${styleMap({
                    // not the whole attribute: the popover positions itself
                    // through this same inline style
                    minWidth: `min(calc(${longest}ch + 48px), 90vw)`,
                })}
                @popover-close=${this._onPopoverClose}
            >
                ${
                    this.opened
                        ? html`<ha-ws-listbox
                              label=${this.label || text}
                              value=${this.value}
                              .items=${this.items}
                              ?align-icons=${this.showLabel}
                              @keydown=${this._onListKeydown}
                              @option-select=${this._onOptionSelect}
                          ></ha-ws-listbox>`
                        : nothing
                }
            </ha-ws-anchored-popover>`;
    }
}

defineElement('ha-ws-select', NRSelect);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-select': NRSelect;
    }
}
