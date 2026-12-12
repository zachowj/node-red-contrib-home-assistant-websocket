import { html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { FormRow } from './FormRow.js';

/**
 * A text input row. Fires `value-changed` `{value}` on user input only.
 *
 * Tag: `<ha-ws-text-field>`
 */
export class NRTextField extends FormRow {
    @property() value = '';

    protected override readonly labelFor = 'control';

    private _onInput(event: Event) {
        this.value = (event.target as HTMLInputElement).value;
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: this.value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    protected renderControl() {
        return html`<input
            id="control"
            type="text"
            .value=${this.value}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            aria-required=${this.requiredState}
            @input=${this._onInput}
        />`;
    }
}

defineElement('ha-ws-text-field', NRTextField);
