import { css, html, LitElement, type PropertyValues } from 'lit';
import { property, query } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';

import { defineElement } from '../../utils/define-element.js';

export interface DialogButton {
    /** What `dialog-action` tells. Keep it when a button changes, so that the
     * button keeps the focus. */
    action: string;
    label: string;
    primary?: boolean;
    disabled?: boolean;
    /** The focus starts here when the dialog opens. */
    initialFocus?: boolean;
}

/**
 * A modal dialog that looks like Node-RED's own: a title, the content in the
 * default slot and a row of buttons. Set `open` to show it. No key pressed
 * while it is open reaches the page, so Node-RED's shortcuts stay quiet.
 *
 * A button only fires `dialog-action`; the owner decides whether to close.
 * Escape closes. Closing returns the focus to where it was, so close the dialog
 * before removing it.
 *
 * The focus starts on the button with `initialFocus`, else on the slotted
 * element with `autofocus`, else on the first control.
 *
 * Tag: `<ha-ws-dialog>`
 *
 * @fires dialog-action - `{action}` when a button is pressed
 * @fires dialog-close - after it closed, whatever closed it
 * @cssprop [--dialog-width=500px] - Its width, on a page wide enough
 */
export class HaDialog extends LitElement {
    static override styles = css`
        :host {
            display: contents;
        }

        dialog {
            box-sizing: border-box;
            flex-direction: column;
            width: var(--dialog-width, 500px);
            max-width: calc(100vw - 32px);
            max-height: calc(100vh - 32px);
            padding: 0;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 6px;
            background: var(--nrwc-background, #fff);
            box-shadow: 1px 1px 4px var(--nrwc-shadow, rgba(0, 0, 0, 0.2));
            color: var(--nrwc-dialog-text-color, #555);
            font-family: var(
                --nrwc-font-family,
                'Helvetica Neue',
                Arial,
                Helvetica,
                sans-serif
            );
            font-size: var(--nrwc-font-size, 14px);
            line-height: 20px;
            overflow: hidden;
        }

        dialog[open] {
            display: flex;
        }

        dialog:focus {
            outline: none;
        }

        dialog::backdrop {
            background: var(--nrwc-dialog-backdrop, rgba(160, 160, 160, 0.5));
        }

        h2 {
            flex: none;
            margin: 0;
            padding: 10px;
            border-bottom: 1px solid var(--nrwc-border-color-strong, #bbb);
            background: var(--nrwc-dialog-title-background, #f3f3f3);
            color: var(--nrwc-dialog-title-color, #444);
            font-size: inherit;
            font-weight: bold;
            line-height: 19px;
        }

        .content {
            flex: 0 1 auto;
            min-height: 0;
            padding: 25px 25px 17px;
            overflow: auto;
        }

        .buttons {
            display: flex;
            flex: none;
            flex-wrap: wrap;
            justify-content: flex-end;
            gap: 8px 16px;
            padding: 11px 20px 14px;
            border-top: 1px solid var(--nrwc-border-color-subtle, #ddd);
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        button {
            box-sizing: border-box;
            margin: 0;
            padding: 6px 14px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 2px;
            background: var(--nrwc-dialog-button-background, #fff);
            color: var(--nrwc-dialog-button-color, #888);
            cursor: pointer;
            font: inherit;
            user-select: none;
        }

        button:focus {
            outline: 1px solid var(--nrwc-dialog-button-focus-ring, #5596e6);
            outline-offset: 1px;
            color: var(--nrwc-dialog-button-color-focus, #666);
        }

        button:hover {
            background: var(--nrwc-dialog-button-background-hover, #e6e6e6);
            color: var(--nrwc-dialog-button-color-hover, #666);
        }

        button:active {
            background: var(--nrwc-dialog-button-background-active, #efefef);
            color: var(--nrwc-dialog-button-color-active, #666);
        }

        button.primary {
            border-color: var(--nrwc-action-background, #ad1625);
            background: var(--nrwc-action-background, #ad1625);
            color: var(--nrwc-action-color, #eee);
        }

        button.primary:hover {
            border-color: var(--nrwc-action-background-hover, #6e0a1e);
            background: var(--nrwc-action-background-hover, #6e0a1e);
        }

        button:disabled,
        button.primary:disabled {
            border-color: var(--nrwc-border-color, #ccc);
            background: var(--nrwc-dialog-button-background, #fff);
            color: var(--nrwc-dialog-button-color-disabled, #bbb);
            cursor: default;
        }
    `;

    @property() heading = '';

    @property({ attribute: false }) buttons: DialogButton[] = [];

    @property({ type: Boolean, reflect: true }) open = false;

    @query('dialog') private readonly _dialog!: HTMLDialogElement;

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._keepStrayKeys(false);
        this.open = false;
    }

    protected override updated(changed: PropertyValues<this>): void {
        if (!changed.has('open') || this.open === this._dialog.open) return;
        if (this.open) {
            this._keepStrayKeys(true);
            this._dialog.showModal();
            this._initialFocus()?.focus();
        } else {
            this._dialog.close();
        }
    }

    // `showModal` doesn't look for `autofocus` in slotted content
    private _initialFocus(): HTMLElement | null {
        const button = this.buttons.findIndex((b) => b.initialFocus);
        return button >= 0
            ? this.renderRoot.querySelectorAll('button')[button]
            : this.querySelector<HTMLElement>('[autofocus]');
    }

    private _keepStrayKeys(keep: boolean): void {
        for (const type of ['keydown', 'keypress', 'keyup'] as const) {
            if (keep) window.addEventListener(type, this._onStrayKey, true);
            else window.removeEventListener(type, this._onStrayKey, true);
        }
    }

    // When the focused element is hidden or disabled the focus goes to the
    // body, outside the dialog
    private readonly _onStrayKey = (e: KeyboardEvent): void => {
        if (this._dialog.open && e.target === document.body) {
            e.stopImmediatePropagation();
        }
    };

    private readonly _stop = (e: Event): void => e.stopPropagation();

    private _onClose(): void {
        this._keepStrayKeys(false);
        this.open = false;
        this.dispatchEvent(
            new CustomEvent('dialog-close', { bubbles: true, composed: true }),
        );
    }

    private _press(action: string): void {
        this.dispatchEvent(
            new CustomEvent<{ action: string }>('dialog-action', {
                detail: { action },
                bubbles: true,
                composed: true,
            }),
        );
    }

    override render() {
        return html`<dialog
            aria-labelledby="title"
            @close=${this._onClose}
            @keydown=${this._stop}
            @keypress=${this._stop}
            @keyup=${this._stop}
        >
            <h2 id="title">${this.heading}</h2>
            <div class="content"><slot></slot></div>
            <div class="buttons">
                ${repeat(
                    this.buttons,
                    ({ action }) => action,
                    ({ action, label, primary, disabled }) =>
                        html`<button
                            type="button"
                            class=${primary ? 'primary' : ''}
                            ?disabled=${disabled}
                            @click=${() => this._press(action)}
                        >
                            ${label}
                        </button>`,
                )}
            </div>
        </dialog>`;
    }
}

defineElement('ha-ws-dialog', HaDialog);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-dialog': HaDialog;
    }
}
