import { css, html, LitElement } from 'lit';
import { property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';

import { defineElement } from '../../utils/define-element.js';

/**
 * One section of a `<ha-ws-accordion>`: a header with `label`, and its content.
 *
 * Tag: `<ha-ws-accordion-item>`
 *
 * Parts: `header`, `panel`.
 */
export class HaWsAccordionItem extends LitElement {
    static override styles = css`
        :host {
            display: block;
            border: 1px solid var(--nrwc-border-color-subtle, #ddd);
            border-radius: 3px;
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

        details {
            margin: 0;
        }

        summary {
            align-items: center;
            background: var(--nrwc-background-inactive, #f0f0f0);
            cursor: pointer;
            display: flex;
            font-weight: 600;
            gap: 8px;
            list-style: none;
            min-height: 20px;
            padding: 8px 10px;
            user-select: none;
        }

        summary::-webkit-details-marker {
            display: none;
        }

        summary::before {
            border-bottom: 1px solid currentColor;
            border-right: 1px solid currentColor;
            content: '';
            flex: 0 0 6px;
            height: 6px;
            transform: rotate(-45deg);
            transition: transform 0.15s ease;
            width: 6px;
        }

        details[open] > summary::before {
            transform: rotate(45deg);
        }

        summary:focus-visible {
            outline: 2px solid var(--nrwc-focus-ring-color, #5596e6);
            outline-offset: -2px;
            position: relative;
            z-index: 1;
        }

        .panel {
            border-top: 1px solid var(--nrwc-border-color-subtle, #ddd);
            padding: 10px;
        }

        details::details-content {
            block-size: 0;
            overflow: hidden;
            transition:
                block-size 0.18s ease,
                content-visibility 0.18s allow-discrete;
        }

        details[open]::details-content {
            block-size: auto;
        }

        @media (prefers-reduced-motion: reduce) {
            details::details-content,
            summary::before {
                transition: none;
            }
        }
    `;

    @property({ type: String }) label = '';

    @property({ type: Boolean, reflect: true }) open = false;

    @state() private _headerTabIndex = -1;

    override focus(options?: FocusOptions): void {
        this.shadowRoot?.querySelector('summary')?.focus(options);
    }

    setHeaderTabIndex(value: number): void {
        this._headerTabIndex = value;
    }

    override render() {
        return html`<details ?open=${live(this.open)}>
            <summary part="header" tabindex=${this._headerTabIndex}>
                ${this.label}
            </summary>
            <div class="panel" part="panel"><slot></slot></div>
        </details>`;
    }
}

defineElement('ha-ws-accordion-item', HaWsAccordionItem);

/**
 * Sections that open and close. It keeps exactly one open: the first marked
 * `open`, or else the first. With `multiple`, each opens and closes by itself,
 * and all can be closed.
 *
 * Its headers are one tab stop, or one each with `multiple`. The arrow keys,
 * Home and End move between them.
 *
 * Tag: `<ha-ws-accordion>`
 */
export class HaWsAccordion extends LitElement {
    static override styles = css`
        :host {
            display: block;
        }

        ::slotted(ha-ws-accordion-item:not(:last-child)) {
            margin-bottom: 6px;
        }
    `;

    @property({ type: Boolean, reflect: true }) multiple = false;

    private _activeItem?: HaWsAccordionItem;

    private readonly _onItemClick = (event: MouseEvent): void => {
        const item = event.target;
        if (!(item instanceof HaWsAccordionItem)) return;
        if (!this._items().includes(item)) return;
        if (
            !event
                .composedPath()
                .some(
                    (target) =>
                        target instanceof HTMLElement &&
                        target.tagName === 'SUMMARY',
                )
        ) {
            return;
        }

        event.preventDefault();
        if (this.multiple) item.open = !item.open;
        else this._setActive(item);
    };

    private readonly _onKeyDown = (event: KeyboardEvent): void => {
        const items = this._items();
        if (items.length === 0) return;

        const current = event.target;
        if (!(current instanceof HaWsAccordionItem)) return;

        const index = items.indexOf(current);
        if (index < 0) return;

        let nextIndex: number | undefined;
        switch (event.key) {
            case 'ArrowUp':
            case 'ArrowLeft':
                nextIndex = (index + items.length - 1) % items.length;
                break;
            case 'ArrowDown':
            case 'ArrowRight':
                nextIndex = (index + 1) % items.length;
                break;
            case 'Home':
                nextIndex = 0;
                break;
            case 'End':
                nextIndex = items.length - 1;
                break;
            default:
                return;
        }

        event.preventDefault();
        items[nextIndex].focus();
    };

    override connectedCallback(): void {
        super.connectedCallback();
        this.addEventListener('click', this._onItemClick);
        this.addEventListener('keydown', this._onKeyDown);
    }

    override disconnectedCallback(): void {
        this.removeEventListener('click', this._onItemClick);
        this.removeEventListener('keydown', this._onKeyDown);
        super.disconnectedCallback();
    }

    private _items(): HaWsAccordionItem[] {
        return Array.from(this.children).filter(
            (child): child is HaWsAccordionItem =>
                child instanceof HaWsAccordionItem,
        );
    }

    private _syncItems(): void {
        const items = this._items();
        if (this.multiple) {
            for (const item of items) item.setHeaderTabIndex(0);
            return;
        }
        if (items.length === 0) {
            this._activeItem = undefined;
            return;
        }

        const activeItem =
            items.find((item) => item.open) ??
            (this._activeItem && items.includes(this._activeItem)
                ? this._activeItem
                : items[0]);
        this._setActive(activeItem);
    }

    private _setActive(activeItem: HaWsAccordionItem): void {
        this._activeItem = activeItem;
        for (const item of this._items()) {
            const active = item === activeItem;
            item.open = active;
            item.setHeaderTabIndex(active ? 0 : -1);
        }
    }

    private _onSlotChange(): void {
        this._syncItems();
    }

    override firstUpdated(): void {
        this._syncItems();
    }

    override render() {
        return html`<slot @slotchange=${this._onSlotChange}></slot>`;
    }
}

defineElement('ha-ws-accordion', HaWsAccordion);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-accordion': HaWsAccordion;
        'ha-ws-accordion-item': HaWsAccordionItem;
    }
}
