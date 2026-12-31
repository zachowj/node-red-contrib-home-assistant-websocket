import { css, html, LitElement } from 'lit';
import { property } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';

/** The Home Assistant logo */
const LOGO = html`<svg
    width="24"
    height="24"
    viewBox="0 0 240 240"
    fill="none"
    aria-hidden="true"
>
    <path
        fill="#F2F4F9"
        d="M240 224.762C240 233.012 233.25 239.762 225 239.762H15C6.75 239.762 0 233.012 0 224.762V134.762C0 126.512 4.77 114.993 10.61 109.153L109.39 10.3725C115.22 4.5425 124.77 4.5425 130.6 10.3725L229.39 109.162C235.22 114.992 240 126.522 240 134.772V224.772V224.762Z"
    />
    <path
        fill="#18BCF2"
        d="M229.39 109.153L130.61 10.3725C124.78 4.5425 115.23 4.5425 109.4 10.3725L10.61 109.153C4.78 114.983 0 126.512 0 134.762V224.762C0 233.012 6.75 239.762 15 239.762H107.27L66.64 199.132C64.55 199.852 62.32 200.262 60 200.262C48.7 200.262 39.5 191.062 39.5 179.762C39.5 168.462 48.7 159.262 60 159.262C71.3 159.262 80.5 168.462 80.5 179.762C80.5 182.092 80.09 184.322 79.37 186.412L111 218.042V102.162C104.2 98.8225 99.5 91.8425 99.5 83.7725C99.5 72.4725 108.7 63.2725 120 63.2725C131.3 63.2725 140.5 72.4725 140.5 83.7725C140.5 91.8425 135.8 98.8225 129 102.162V183.432L160.46 151.972C159.84 150.012 159.5 147.932 159.5 145.772C159.5 134.472 168.7 125.272 180 125.272C191.3 125.272 200.5 134.472 200.5 145.772C200.5 157.072 191.3 166.272 180 166.272C177.5 166.272 175.12 165.802 172.91 164.982L129 208.892V239.772H225C233.25 239.772 240 233.022 240 224.772V134.772C240 126.522 235.23 115.002 229.39 109.162V109.153Z"
    />
</svg>`;

/**
 * How many nodes have issues, beside the Home Assistant logo, for the
 * editor's header. Hidden while `count` is 0.
 *
 * Tag: `<ha-ws-issue-badge>`
 *
 * @fires issues-open - when the count is pressed
 */
export class HaIssueBadge extends LitElement {
    static override styles = css`
        :host {
            display: inline-flex;
            align-items: center;
        }

        :host([count='0']) {
            display: none;
        }

        button {
            display: flex;
            gap: 4px;
            align-items: center;
            height: 24px;
            margin: 0;
            padding: 0 0 0 5px;
            border: 0;
            background: none;
            color: var(--nrwc-color-warning, #cab200);
            cursor: pointer;
            font: inherit;
            font-size: 24px;
            line-height: 1;
        }

        button:hover {
            color: var(--nrwc-color-warning-hover, #ffcf70);
        }

        button:focus-visible {
            outline: 2px solid var(--nrwc-focus-ring-color, #5596e6);
        }

        /* The triangle is as tall as the logo, their bottoms level */
        .fa-icon {
            position: relative;
            top: 1px;
            font-size: 25px;
        }
    `;

    @property({ type: Number, reflect: true }) count = 0;

    /** What is counted, already translated. */
    @property() label = '';

    private _open(): void {
        this.dispatchEvent(
            new CustomEvent('issues-open', { bubbles: true, composed: true }),
        );
    }

    override render() {
        return html`${LOGO}<button
                type="button"
                title=${this.label}
                aria-label="${this.label} (${this.count})"
                @click=${this._open}
            >
                <span>${this.count}</span>
                ${unsafeHTML(FA_ICONS.warning)}
            </button>`;
    }
}

defineElement('ha-ws-issue-badge', HaIssueBadge);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-issue-badge': HaIssueBadge;
    }
}
