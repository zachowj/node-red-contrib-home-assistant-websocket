import { css, html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';

/**
 * A multiline text row. The text is the value exactly as typed.
 *
 * Tag: `<ha-ws-textarea-field>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaTextArea extends FormRow {
    static override styles = [
        formRowStyles,
        css`
            textarea {
                box-sizing: border-box;
                width: 100%;
                min-height: 68px;
                padding: 6px;
                border: 1px solid
                    var(
                        --nrwc-border-color,
                        var(--red-ui-form-input-border-color, #ccc)
                    );
                border-radius: 4px;
                background: var(
                    --nrwc-input-background,
                    var(--red-ui-form-input-background, #fff)
                );
                color: inherit;
                font-family: var(
                    --nrwc-font-family-monospace,
                    var(--red-ui-monospace-font, monospace)
                );
                font-size: inherit;
                resize: vertical;
            }
        `,
    ];

    @property() value = '';

    protected override readonly labelFor = 'control';

    protected renderControl() {
        return html`<textarea
            id="control"
            .value=${this.value}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            @input=${(e: Event) => {
                this.value = (e.target as HTMLTextAreaElement).value;
                this.emitValueChanged(this.value);
            }}
        ></textarea>`;
    }
}

defineElement('ha-ws-textarea-field', HaTextArea);
