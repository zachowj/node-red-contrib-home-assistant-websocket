import { css, html, LitElement } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import { dialogButtonStyles } from '../HaDialog/dialog-button-styles.js';
import { smallButtonStyles } from './small-button-styles.js';

/**
 * Why Data stays as it is. `parse`, `parseJsonata`: it isn't JSON, or isn't
 * JSONata. `notObject`: the expression isn't a plain object literal. `assigns`:
 * it assigns a variable, which another value may read. `template`: no key can
 * move, and one that has a field holds a template. `nothing`: no key can move.
 */
export type ActionConvertStop =
    'parse' | 'parseJsonata' | 'notObject' | 'assigns' | 'template' | 'nothing';

/**
 * The button under an action's Data that moves its keys into action fields, and
 * why it can't. `ha-ws-action-form` shows, disables and explains it; put it in
 * the form's light DOM, where the row belongs.
 *
 * Tag: `<ha-ws-action-convert>`
 *
 * @fires action-convert - the button was pressed
 */
export class HaActionConvert extends LitElement {
    static override styles = [
        smallButtonStyles,
        dialogButtonStyles,
        css`
            /* under Data's input, in line with it; the reason wraps beside the
               button */
            :host {
                display: flex;
                align-items: center;
                gap: 8px;
                margin: -8px 0 12px 104px;
            }

            :host([hidden]) {
                display: none;
            }

            button {
                flex: none;
            }

            span {
                font-size: 0.85em;
                opacity: 0.8;
            }
        `,
    ];

    @property({ type: Boolean }) disabled = false;

    /** Why Data can't be converted. */
    @property() reason?: ActionConvertStop;

    private _press(): void {
        this.dispatchEvent(
            new CustomEvent('action-convert', {
                bubbles: true,
                composed: true,
            }),
        );
    }

    override render() {
        return html`<button
                type="button"
                id="ha-action-convert"
                aria-describedby="ha-action-convert-reason"
                ?disabled=${this.disabled}
                @click=${this._press}
            >
                ${t('actionConvert.button')}
            </button>
            <span id="ha-action-convert-reason"
                >${this.reason ? t(`actionConvert.${this.reason}`) : ''}</span
            >`;
    }
}

defineElement('ha-ws-action-convert', HaActionConvert);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-action-convert': HaActionConvert;
    }
}
