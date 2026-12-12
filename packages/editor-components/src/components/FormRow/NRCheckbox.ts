import { css, html } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';

import { defineElement } from '../../utils/define-element.js';
import { formRowStyles } from './form-row-styles.js';
import { FormRow } from './FormRow.js';

/**
 * A checkbox row, laid out like Node-RED's: the box at the row's edge, then its
 * label. Fires `value-changed` `{value: boolean}` on user input only.
 *
 * Tag: `<ha-ws-checkbox>`
 */
export class NRCheckbox extends FormRow {
    static override styles = [
        formRowStyles,
        css`
            input {
                flex: none;
                margin: 4px 0 0;
                cursor: pointer;
            }

            label {
                display: block;
                width: auto;
                padding: 0;
                cursor: pointer;
            }

            .control {
                flex: 1 1 0;
            }
        `,
    ];

    @property({ type: Boolean }) checked = false;

    protected override readonly labelFor = 'control';

    private _onChange(event: Event) {
        this.checked = (event.target as HTMLInputElement).checked;
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: this.checked },
                bubbles: true,
                composed: true,
            }),
        );
    }

    protected renderControl() {
        return html`<input
            id="control"
            type="checkbox"
            .checked=${live(this.checked)}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            aria-required=${this.requiredState}
            @change=${this._onChange}
        />`;
    }

    override render() {
        return html`<div class="row">
            ${this.renderControl()}
            <div class="control">
                ${this.renderLabel()}${this.renderMessages()}
            </div>
        </div>`;
    }
}

defineElement('ha-ws-checkbox', NRCheckbox);
