import '../HaAlert/HaAlert.js';
import './HaDialog.js';

import { css, html, LitElement, nothing } from 'lit';
import { property, query } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';

/**
 * The dialog with the environment data for a bug report. Set `text` again once
 * the data is there. Copying is up to the owner: set `error` if it fails.
 *
 * Tag: `<ha-ws-diagnostics-dialog>`
 *
 * @fires copy-text - `{text}`, the text with the user's edits
 * @fires dialog-close - after it closed
 */
export class HaDiagnosticsDialog extends LitElement {
    static override styles = css`
        :host {
            display: contents;
        }

        ha-ws-dialog {
            --dialog-width: 452px;
        }

        textarea {
            box-sizing: border-box;
            display: block;
            width: 100%;
            margin: 0 0 10px;
            padding: 6px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            color: var(--nrwc-text-color, #555);
            font: inherit;
            line-height: 20px;
            resize: none;
        }

        textarea:focus {
            border-color: var(--nrwc-focus-ring-color, #5596e6);
            outline: none;
        }
    `;

    @property() heading = '';

    @property() text = '';

    @property() error = '';

    @property({ attribute: 'copy-label' }) copyLabel = '';

    @property({ attribute: 'close-label' }) closeLabel = '';

    @property({ type: Boolean, reflect: true }) open = false;

    @query('textarea') private readonly _textarea!: HTMLTextAreaElement;

    private _onAction(e: CustomEvent<{ action: string }>): void {
        e.stopPropagation();
        if (e.detail.action === 'close') {
            this.open = false;
            return;
        }
        this.dispatchEvent(
            new CustomEvent<{ text: string }>('copy-text', {
                detail: { text: this._textarea.value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    override render() {
        return html`<ha-ws-dialog
            .heading=${this.heading}
            .buttons=${[
                { action: 'copy', label: this.copyLabel },
                { action: 'close', label: this.closeLabel },
            ]}
            .open=${this.open}
            @dialog-action=${this._onAction}
            @dialog-close=${() => (this.open = false)}
        >
            ${
                this.error
                    ? html`<ha-ws-alert role="alert"
                          >${this.error}</ha-ws-alert
                      >`
                    : nothing
            }
            <textarea
                rows="12"
                aria-label=${this.heading}
                autofocus
                .value=${this.text}
            ></textarea>
        </ha-ws-dialog>`;
    }
}

defineElement('ha-ws-diagnostics-dialog', HaDiagnosticsDialog);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-diagnostics-dialog': HaDiagnosticsDialog;
    }
}
