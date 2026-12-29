import { css, html } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

import copyText from '../../utils/clipboard.js';
import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import notify from '../../utils/notify.js';
import { t } from '../../utils/translate.js';
import generateWebhookId from '../../utils/webhook-id.js';
import { NRTextField } from '../FormRow/NRTextField.js';
import { dialogButtonStyles } from '../HaDialog/dialog-button-styles.js';

/**
 * The row for a webhook's id: a text input with a button that copies the
 * webhook's URL and one that makes a new id.
 *
 * Tag: `<ha-ws-webhook-id>`
 *
 * @fires value-changed - `{value}` when the user types or makes a new id
 * @fires change - after it, for Node-RED's validation
 * @fires ha-ws-notify - `{message, type}`: whether the URL was copied
 */
export class HaWebhookId extends NRTextField {
    static override styles = [
        ...NRTextField.styles,
        dialogButtonStyles,
        css`
            .id {
                display: flex;
                gap: 10px;
            }

            .id input {
                flex: 1;
                min-width: 0;
            }

            /* Node-RED's .editor-button, which doesn't reach a shadow root */
            button {
                flex: none;
                height: 34px;
                padding: 0 9.5px;
                font: inherit;
            }

            button:focus-visible {
                outline: 1px solid var(--nrwc-dialog-button-focus-ring, #5596e6);
            }
        `,
    ];

    private async _copy() {
        const copied = await copyText(
            `https://<ip>:<port>/api/webhook/${this.value}`,
        );
        notify(this, {
            message: t(copied ? 'webhookId.copied' : 'webhookId.copyFailed'),
            type: copied ? 'success' : 'error',
        });
    }

    private _regenerate() {
        this.value = generateWebhookId();
        this.emitValueChanged(this.value);
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    private _renderButton(
        id: string,
        label: string,
        icon: string,
        onClick: () => void,
    ) {
        return html`<button
            id=${id}
            type="button"
            title=${label}
            aria-label=${label}
            @click=${onClick}
        >
            ${unsafeHTML(icon)}
        </button>`;
    }

    protected override renderControl() {
        return html`<div class="id">
            ${super.renderControl()}${this._renderButton(
                'copyId',
                t('webhookId.copy'),
                FA_ICONS.copy,
                this._copy,
            )}${this._renderButton(
                'refresh',
                t('webhookId.regenerate'),
                FA_ICONS.refresh,
                this._regenerate,
            )}
        </div>`;
    }
}

defineElement('ha-ws-webhook-id', HaWebhookId);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-webhook-id': HaWebhookId;
    }
}
