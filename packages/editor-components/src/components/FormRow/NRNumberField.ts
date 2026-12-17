import { css, html, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';

import { defineElement } from '../../utils/define-element.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import { errorBorderColor, formRowStyles } from './form-row-styles.js';
import { FormRow } from './FormRow.js';

// HTML's "valid floating-point number": a number input blanks anything else
const NUMBER = /^-?(\d+|\d*\.\d+)([eE][-+]?\d+)?$/;

/** Whether a number input can show the text as it is. */
function fitsNumberInput(text: string): boolean {
    return text === '' || (NUMBER.test(text) && Number.isFinite(Number(text)));
}

/**
 * A number input row, with the native input's keys, spinner and `min`, `max`
 * and `step`. `value` reads back as it was set until the user edits it, and then
 * is the input's string.
 *
 * A value a number input can't show (`abc`, a template) is kept, in a text
 * input until the user has replaced it.
 *
 * Tag: `<ha-ws-number-field>`
 *
 * @fires value-changed - `{value}` on user input only
 * @fires change - when the input's does, for Node-RED's validation
 */
export class NRNumberField extends ValueElementMixin<
    typeof FormRow,
    string | number
>(FormRow) {
    static override shadowRootOptions: ShadowRootInit = {
        ...FormRow.shadowRootOptions,
        delegatesFocus: true,
    };

    static override styles = [
        formRowStyles,
        css`
            :host(.input-error) input {
                border-color: ${errorBorderColor};
            }

            .box {
                position: relative;
            }

            /* the unit sits inside the input, left of the native spinner */
            .unit {
                position: absolute;
                top: 0;
                bottom: 0;
                right: 26px;
                display: flex;
                align-items: center;
                max-width: 40%;
                overflow: hidden;
                white-space: nowrap;
                pointer-events: none;
                color: var(
                    --nrwc-text-color-placeholder,
                    var(--red-ui-secondary-text-color, #888)
                );
            }

            input.with-unit {
                padding-right: calc(26px + var(--unit-width, 2ch) + 6px);
            }
        `,
    ];

    @property() min?: number | string;
    @property() max?: number | string;
    @property() step?: number | string;
    @property() placeholder = '';
    /** A unit of measurement, shown inside the input at its end. */
    @property() unit = '';
    @property({ type: Boolean, reflect: true }) disabled = false;

    protected override readonly labelFor = 'control';

    /** The value is one a number input would blank. */
    @state() private _asText = false;

    // what the user's last keystroke left, which must not switch the input
    private _typed?: string;

    private get _text(): string {
        return String(this.value ?? '');
    }

    protected override willUpdate(changed: PropertyValues) {
        if (changed.has('_value') && this.value !== this._typed) {
            this._asText = !fitsNumberInput(this._text);
        }
    }

    private _onInput(event: Event) {
        const { value } = event.target as HTMLInputElement;
        this._typed = value;
        if (value === this._text) return;
        this.value = value;
        this.emitValueChanged(value);
    }

    private _onChange() {
        this._asText = !fitsNumberInput(this._text);
        // the input's own event stays in the shadow root
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    protected renderControl() {
        const input = this._renderInput();
        if (!this.unit) return input;
        return html`<div class="box">
            ${input}<span class="unit" part="unit">${this.unit}</span>
        </div>`;
    }

    private _renderInput() {
        return html`<input
            class=${this.unit ? 'with-unit' : nothing}
            style=${this.unit ? `--unit-width: ${this.unit.length}ch` : nothing}
            id="control"
            type=${this._asText ? 'text' : 'number'}
            min=${this.min ?? nothing}
            max=${this.max ?? nothing}
            step=${this.step ?? nothing}
            placeholder=${this.placeholder || nothing}
            .value=${live(this._text)}
            ?disabled=${this.disabled}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            aria-required=${this.requiredState}
            @input=${this._onInput}
            @change=${this._onChange}
        />`;
    }
}

defineElement('ha-ws-number-field', NRNumberField);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-number-field': NRNumberField;
    }
}
