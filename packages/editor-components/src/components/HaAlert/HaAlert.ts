import { css, html, LitElement } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';

export type AlertType = 'error' | 'warning';

/**
 * A banner with a message, which may hold links. The content is the slot, so
 * it stays in the document and takes its link and text styles. Set `hidden` to
 * hide it. Long text wraps: the banner never widens what holds it.
 *
 * Tag: `<ha-ws-alert>`
 *
 * `type` is `error` (the default), the red box, or `warning`, the green box of
 * the beta version notice.
 */
export class HaAlert extends LitElement {
    static override styles = css`
        :host {
            display: block;
            box-sizing: border-box;
            /* a tray opens as wide as its content, so a long message would
               widen it rather than wrap */
            contain: inline-size;
            overflow-wrap: anywhere;
            margin-bottom: 10px;
            padding: 10px;
            border: 1px solid var(--nrwc-alert-border-color, #f1a899);
            border-radius: 4px;
            background: var(--nrwc-alert-background, #fddfdf);
            color: var(--nrwc-alert-color, #5f3f3f);
        }

        :host([type='warning']) {
            background: var(--nrwc-alert-warning-background, #77dd77);
            color: var(--nrwc-alert-warning-color, #853e3d);
        }

        /* the box is light in every theme, where a dark theme's link colour
           can't be read; important, to beat the page's own rules */
        ::slotted(a) {
            color: inherit !important;
            text-decoration: underline !important;
        }

        :host([hidden]) {
            display: none;
        }
    `;

    @property({ reflect: true }) type: AlertType = 'error';

    override render() {
        return html`<slot></slot>`;
    }
}

defineElement('ha-ws-alert', HaAlert);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-alert': HaAlert;
    }
}
