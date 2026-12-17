import { css, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { hexToRgb, parseRgbText, rgbToHex } from '../../utils/field-values.js';
import { t } from '../../utils/translate.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';

/**
 * An RGB colour row: a colour picker and an `r, g, b` box. `value` is
 * `[r, g, b]`. A value it can't show is kept until the user changes it.
 *
 * Tag: `<ha-ws-color-field>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaColorField extends FormRow {
    static override styles = [
        formRowStyles,
        css`
            .parts {
                display: flex;
                gap: 4px;
            }
            input[type='color'] {
                flex: 0 0 48px;
                box-sizing: border-box;
                height: 34px;
                padding: 2px;
                cursor: pointer;
            }
        `,
    ];

    @property() value: unknown = [];

    @state() private _draft?: string;

    protected override readonly labelFor = 'control';

    private _set(rgb: [number, number, number]) {
        this._draft = undefined;
        this.value = rgb;
        this.emitValueChanged(rgb);
    }

    protected renderControl() {
        const hex = rgbToHex(this.value);
        const text =
            this._draft ??
            (hex
                ? (this.value as number[]).join(', ')
                : JSON.stringify(this.value ?? ''));
        return html`<div class="parts">
            <input
                type="color"
                aria-label=${t('fieldForm.colorPicker')}
                .value=${hex ?? '#000000'}
                @input=${(e: Event) => {
                    const rgb = hexToRgb((e.target as HTMLInputElement).value);
                    if (rgb) this._set(rgb);
                }}
            />
            <input
                id="control"
                type="text"
                placeholder="255, 255, 255"
                .value=${text}
                aria-invalid=${this._draft !== undefined ? 'true' : nothing}
                aria-describedby=${this.describedBy}
                @input=${(e: Event) => {
                    const raw = (e.target as HTMLInputElement).value;
                    const rgb = parseRgbText(raw);
                    if (rgb) this._set(rgb);
                    else this._draft = raw;
                }}
            />
        </div>`;
    }
}

defineElement('ha-ws-color-field', HaColorField);
