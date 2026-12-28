import { css, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';

import { defineElement } from '../../utils/define-element.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import { errorBorderColor, formRowStyles } from './form-row-styles.js';
import { FormRow } from './FormRow.js';

/**
 * A text input row. With `type="password"` (or any other input type) the input
 * is of that type, and a `prefix` or `suffix` is shown inside the input at its
 * start or end. `markInvalid` marks the input invalid without an error text.
 *
 * Tag: `<ha-ws-text-field>`
 *
 * @fires value-changed - `{value}` on user input only
 * @fires change - when the input's does, for Node-RED's validation
 */
export class NRTextField extends ValueElementMixin(FormRow) {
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

            .affix {
                position: absolute;
                top: 0;
                bottom: 0;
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

            .prefix {
                left: 6px;
            }

            .suffix {
                right: 6px;
            }

            input.with-prefix {
                padding-left: calc(var(--prefix-width, 0ch) + 12px);
            }

            input.with-suffix {
                padding-right: calc(var(--suffix-width, 0ch) + 12px);
            }
        `,
    ];

    /** The input's type, such as `password` or `url`. */
    @property() type = 'text';
    @property() prefix = '';
    @property() suffix = '';
    @property() placeholder = '';
    @property() autocomplete: AutoFill = '';
    @property({ type: Boolean }) markInvalid = false;

    protected override readonly labelFor = 'control';

    protected override get invalid() {
        return this.markInvalid ? 'true' : super.invalid;
    }

    private _onInput(event: Event) {
        this.value = (event.target as HTMLInputElement).value;
        this.emitValueChanged(this.value);
    }

    private _onChange() {
        // the input's own event stays in the shadow root
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    protected renderControl() {
        const input = html`<input
            id="control"
            class=${
                [this.prefix && 'with-prefix', this.suffix && 'with-suffix']
                    .filter(Boolean)
                    .join(' ') || nothing
            }
            style=${
                this.prefix || this.suffix
                    ? `--prefix-width: ${this.prefix.length}ch; --suffix-width: ${this.suffix.length}ch`
                    : nothing
            }
            type=${this.type || 'text'}
            .value=${live(String(this.value ?? ''))}
            placeholder=${this.placeholder || nothing}
            autocomplete=${this.autocomplete || nothing}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            aria-required=${this.requiredState}
            @input=${this._onInput}
            @change=${this._onChange}
        />`;
        if (!this.prefix && !this.suffix) return input;
        return html`<div class="box">
            ${
                this.prefix
                    ? html`<span class="affix prefix" part="prefix"
                          >${this.prefix}</span
                      >`
                    : nothing
            }
            ${input}
            ${
                this.suffix
                    ? html`<span class="affix suffix" part="suffix"
                          >${this.suffix}</span
                      >`
                    : nothing
            }
        </div>`;
    }
}

defineElement('ha-ws-text-field', NRTextField);
