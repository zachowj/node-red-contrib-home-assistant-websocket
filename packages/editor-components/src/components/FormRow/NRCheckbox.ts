import { css, html } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';

import { defineElement } from '../../utils/define-element.js';
import { upgradeProperties } from '../../utils/value-element.js';
import { errorBorderColor, formRowStyles } from './form-row-styles.js';
import { FormRow } from './FormRow.js';

/**
 * A checkbox row, laid out like Node-RED's: the box at the row's edge, then its
 * label. Its value is `checked`, which holds a boolean whatever it is set to, as
 * a native checkbox does. For Node-RED to bind it by id, the host needs
 * `type="checkbox"` too.
 *
 * Tag: `<ha-ws-checkbox>`
 *
 * @fires value-changed - `{value: boolean}` on user input only
 * @fires change - with it, for Node-RED's validation
 */
export class NRCheckbox extends FormRow {
    static override shadowRootOptions: ShadowRootInit = {
        ...FormRow.shadowRootOptions,
        delegatesFocus: true,
    };

    static override styles = [
        formRowStyles,
        css`
            /* a checkbox's border can't be colored */
            :host(.input-error) input {
                outline: 1px solid ${errorBorderColor};
            }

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

    @property({ attribute: 'checked', type: Boolean }) _checked = false;

    constructor() {
        super();
        upgradeProperties(this, 'checked');
    }

    get checked(): boolean {
        return this._checked;
    }

    set checked(checked: boolean) {
        this._checked = !!checked;
    }

    protected override readonly labelFor = 'control';

    private _onChange(event: Event) {
        this.checked = (event.target as HTMLInputElement).checked;
        this.emitValueChanged(this.checked);
        // the input's own event stays in the shadow root
        this.dispatchEvent(new Event('change', { bubbles: true }));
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
