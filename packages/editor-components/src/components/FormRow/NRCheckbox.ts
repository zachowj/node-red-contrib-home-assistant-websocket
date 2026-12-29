import { css, html } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';

import { defineElement } from '../../utils/define-element.js';
import { upgradeProperties } from '../../utils/value-element.js';
import { errorBorderColor, formRowStyles } from './form-row-styles.js';
import { FormRow } from './FormRow.js';

/**
 * A checkbox row, drawn as a switch at the right edge. It is a native
 * checkbox to the keyboard and screen readers. Its value is `checked`, which
 * holds a boolean whatever it is set to, as a native checkbox does. With
 * `disabled` the switch and label are greyed and it can't be switched. For
 * Node-RED to bind it by id, the host needs `type="checkbox"` too.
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
            .row {
                align-items: center;
                /* a bare row has the switch alone, which stays at the start */
                justify-content: space-between;
                gap: 8px;
            }

            /* wraps in what the switch leaves */
            label {
                flex: 0 1 auto;
                min-width: 0;
                width: auto;
                padding: 0;
                cursor: pointer;
            }

            /* drawn on the input itself: the thumb is a gradient, as not every
               browser gives an input a ::before */
            input {
                --thumb: var(--nrwc-switch-thumb-color, #fff);
                --track: var(
                    --nrwc-switch-background,
                    var(--red-ui-secondary-text-color, #888)
                );

                appearance: none;
                flex: none;
                box-sizing: border-box;
                width: 34px;
                height: 18px;
                margin: 0;
                border: 0;
                border-radius: 9px;
                background: radial-gradient(
                        closest-side,
                        var(--thumb) 90%,
                        transparent
                    )
                    2px 50% / 14px 14px no-repeat var(--track);
                cursor: pointer;
                transition: background-position 0.15s;
            }

            input:checked {
                --track: var(--nrwc-switch-background-checked, #03a9f4);

                background-position-x: 18px;
            }

            input:focus-visible {
                outline: 2px solid
                    var(
                        --nrwc-focus-ring-color,
                        var(
                            --red-ui-form-input-focus-color,
                            rgba(85, 150, 230, 0.8)
                        )
                    );
                outline-offset: 2px;
            }

            /* a ring of its own, so that the focus ring still shows */
            input[aria-invalid='true'],
            :host(.input-error) input {
                box-shadow: 0 0 0 2px ${errorBorderColor};
            }

            input:disabled {
                opacity: 0.4;
                cursor: default;
            }

            :host([disabled]) label {
                color: var(
                    --nrwc-text-color-disabled,
                    var(--red-ui-secondary-text-color-disabled, #bbb)
                );
                cursor: default;
            }

            @media (forced-colors: active) {
                input {
                    --thumb: CanvasText;
                    --track: Canvas;

                    forced-color-adjust: none;
                    border: 1px solid CanvasText;
                }

                input:checked {
                    --thumb: HighlightText;
                    --track: Highlight;
                }
            }
        `,
    ];

    @property({ attribute: 'checked', type: Boolean }) _checked = false;
    @property({ type: Boolean, reflect: true }) disabled = false;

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
            ?disabled=${this.disabled}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            aria-required=${this.requiredState}
            @change=${this._onChange}
        />`;
    }

    override render() {
        return html`<div class="row">
                ${this.renderLabel()}${this.renderControl()}
            </div>
            ${this.renderMessages()}`;
    }
}

defineElement('ha-ws-checkbox', NRCheckbox);
