import { css, html, nothing, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { AnchoredPopover } from '../AnchoredPopover/AnchoredPopover.js';

export interface MenuItem {
    value: string;
    /** Already translated. */
    label: string;
    /** Marks a destructive action. */
    danger?: boolean;
    /**
     * Already translated. Disables the item and shows why under its label; it
     * can still be focused, so that a screen reader reads the reason.
     */
    disabledReason?: string;
}

export interface MenuSelectDetail {
    value: string;
}

let nextId = 0;

/**
 * A menu of actions that drops from its trigger: set `anchor` to the button
 * and `open` to show it. It takes its accessible name from the trigger and
 * keeps the trigger's `aria-haspopup`, `aria-expanded` and `aria-controls`
 * up to date, so the trigger has to be in the same tree as the menu.
 *
 * Opening focuses the first item, or the last with `initialFocus: 'last'`.
 * Arrows, Home, End and first-letter keys move; Enter, Space or a click
 * select; Escape and Tab close. Focus returns to the trigger.
 *
 * An item with a `disabledReason` can't be selected.
 *
 * Parts: `item`.
 *
 * @fires menu-select - `{value}` of the chosen item, before `popover-close`
 * @fires popover-close - the menu closed itself; `open` is already false
 */
export class NRMenu extends AnchoredPopover {
    static override styles = [
        AnchoredPopover.styles,
        css`
            :host {
                /* the popover takes the anchor's width, a button's is tiny */
                min-width: max-content;
                font-family: var(
                    --nrwc-font-family,
                    'Helvetica Neue',
                    Arial,
                    Helvetica,
                    sans-serif
                );
                font-size: var(--nrwc-font-size, 14px);
                color: var(
                    --nrwc-text-color,
                    var(--red-ui-form-text-color, #555)
                );
            }

            [role='menuitem'] {
                box-sizing: border-box;
                display: block;
                width: 100%;
                min-width: 150px;
                padding: 8px 12px;
                border: none;
                background: none;
                color: inherit;
                font: inherit;
                font-size: 13px;
                text-align: start;
                white-space: nowrap;
                cursor: pointer;
            }

            [role='menuitem'][aria-disabled='true'] {
                cursor: default;
            }

            [role='menuitem'][aria-disabled='true'] .label {
                opacity: 0.6;
            }

            .reason {
                display: block;
                font-size: 11px;
                color: var(--nrwc-text-color-placeholder, #666);
            }

            [role='menuitem']:not([aria-disabled='true']):hover,
            [role='menuitem']:focus-visible {
                background: var(
                    --nrwc-background-hover,
                    var(--red-ui-secondary-background-hover, #e6e6e6)
                );
            }

            [role='menuitem']:focus-visible {
                outline: 1px solid
                    var(
                        --nrwc-focus-ring-color,
                        var(--red-ui-form-input-focus-color, #5596e6)
                    );
                outline-offset: -1px;
            }

            [role='menuitem'].danger {
                color: var(--nrwc-text-color-error, #ad1625);
            }
        `,
    ];

    @property({ attribute: false }) items: MenuItem[] = [];
    @property({ attribute: false }) initialFocus: 'first' | 'last' = 'first';

    // The trigger currently marked as expanded
    private _markedTrigger: HTMLElement | null = null;
    private _hadFocus = false;

    constructor() {
        super();
        // the popover dismisses itself on Escape, outside press and scroll
        this.addEventListener('popover-close', () => this._focusTrigger());
        this.addEventListener('keydown', this._onKeydown);
    }

    override connectedCallback(): void {
        super.connectedCallback();
        this.id ||= `ha-ws-menu-${nextId++}`;
        this.setAttribute('role', 'menu');
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._mark(null);
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        // closed by the owner: the focused item is gone once this renders
        if (changed.has('open') && !this.open) {
            this._hadFocus = !!this.shadowRoot?.activeElement;
        }
    }

    protected override updated(changed: PropertyValues<this>): void {
        super.updated(changed);
        if (!changed.has('open') && !changed.has('anchor')) return;
        this._mark(this.open ? this.anchor : null);
        if (this.open && this.anchor) {
            const name =
                this.anchor.getAttribute('aria-label') ??
                this.anchor.textContent?.trim();
            this.setAttribute('aria-label', name ?? '');
            const items = this._itemButtons();
            items[this.initialFocus === 'last' ? items.length - 1 : 0]?.focus({
                preventScroll: true,
            });
        } else if (this._hadFocus) {
            this._focusTrigger();
        }
        this._hadFocus = false;
    }

    private _mark(trigger: HTMLElement | null): void {
        if (this._markedTrigger && this._markedTrigger !== trigger) {
            this._markedTrigger.setAttribute('aria-expanded', 'false');
            this._markedTrigger.removeAttribute('aria-controls');
        }
        this._markedTrigger = trigger;
        trigger?.setAttribute('aria-haspopup', 'menu');
        trigger?.setAttribute('aria-expanded', 'true');
        trigger?.setAttribute('aria-controls', this.id);
    }

    private _focusTrigger(): void {
        if (this.anchor?.isConnected) {
            this.anchor.focus({ preventScroll: true });
        }
    }

    private _itemButtons(): HTMLButtonElement[] {
        return Array.from(
            this.renderRoot.querySelectorAll<HTMLButtonElement>(
                '[role="menuitem"]',
            ),
        );
    }

    private _close(): void {
        this.open = false;
        this._focusTrigger();
    }

    private _select(value: string): void {
        // focus first: the action may move it, or remove the trigger
        this._close();
        this.dispatchEvent(
            new CustomEvent<MenuSelectDetail>('menu-select', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
        this.notifyClosed();
    }

    // Escape is the popover's
    private _onKeydown(e: KeyboardEvent): void {
        if (e.ctrlKey || e.metaKey || e.altKey) {
            // Ctrl+Enter belongs to the Node-RED editor, not to an item
            if (e.key === 'Enter') e.preventDefault();
            return;
        }
        if (e.key === 'Tab') {
            e.preventDefault();
            this._close();
            this.notifyClosed();
            return;
        }
        const items = this._itemButtons();
        const current = items.indexOf(
            this.shadowRoot?.activeElement as HTMLButtonElement,
        );
        let next: HTMLButtonElement | undefined;
        if (e.key === 'ArrowDown') {
            next = items[(current + 1) % items.length];
        } else if (e.key === 'ArrowUp') {
            next = items.at(current <= 0 ? -1 : current - 1);
        } else if (e.key === 'Home') {
            next = items[0];
        } else if (e.key === 'End') {
            next = items.at(-1);
        } else if (e.key.length === 1 && e.key !== ' ') {
            const letter = e.key.toLocaleLowerCase();
            next = [
                ...items.slice(current + 1),
                ...items.slice(0, current + 1),
            ].find((item) =>
                item.textContent?.trim().toLocaleLowerCase().startsWith(letter),
            );
        } else {
            return;
        }
        e.preventDefault();
        next?.focus({ preventScroll: true });
    }

    protected override render() {
        if (!this.open) return html`${nothing}`;
        return html`${this.items.map(
            ({ value, label, danger, disabledReason }, index) => {
                const reasonId = disabledReason && `reason-${index}`;
                return html`<button
                    type="button"
                    role="menuitem"
                    part="item"
                    tabindex="-1"
                    class=${danger ? 'danger' : ''}
                    aria-disabled=${disabledReason ? 'true' : nothing}
                    aria-label=${disabledReason ? label : nothing}
                    aria-describedby=${reasonId || nothing}
                    @click=${() => !disabledReason && this._select(value)}
                >
                    <span class="label">${label}</span>
                    ${
                        disabledReason
                            ? html`<span class="reason" id=${reasonId!}
                                  >${disabledReason}</span
                              >`
                            : nothing
                    }
                </button>`;
            },
        )}`;
    }
}

defineElement('ha-ws-menu', NRMenu);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-menu': NRMenu;
    }
}
