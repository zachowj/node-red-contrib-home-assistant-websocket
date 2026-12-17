import { css, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { formatStructured, parseStructured } from '../../utils/field-values.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';

/**
 * A row for a structured value (an object, list or other JSON), edited as
 * JSON or YAML text. `value` is the parsed value; cleared text is `undefined`.
 * Text that does not parse is
 * kept as typed, as a string, so nothing is dropped; the row marks it invalid
 * and the host shows the message through `error`.
 *
 * Tag: `<ha-ws-structured-field>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaStructuredField extends FormRow {
    static override styles = [
        formRowStyles,
        css`
            textarea {
                box-sizing: border-box;
                width: 100%;
                min-height: 68px;
                padding: 6px;
                border: 1px solid var(--red-ui-form-input-border-color, #ccc);
                border-radius: 4px;
                background: var(--red-ui-form-input-background, #fff);
                color: inherit;
                font-family: var(--red-ui-monospace-font, monospace);
                font-size: inherit;
                resize: vertical;
            }

            textarea[aria-invalid='true'] {
                border-color: var(--red-ui-form-input-border-error-color, #c00);
            }
        `,
    ];

    @property() value: unknown = {};

    /** What the user has typed, while it stands for `value`. */
    @state() private _draft?: string;

    protected override readonly labelFor = 'control';

    private get _text(): string {
        if (this._draft !== undefined) {
            const parsed = parseStructured(this._draft);
            const same = parsed.ok
                ? JSON.stringify(parsed.value) === JSON.stringify(this.value)
                : this._draft === this.value;
            if (same) return this._draft;
        }
        return formatStructured(this.value);
    }

    private get _invalid(): boolean {
        // a string that is not YAML is text that did not parse
        return (
            typeof this.value === 'string' &&
            this.value.trim() !== '' &&
            !parseStructured(this.value).ok
        );
    }

    protected renderControl() {
        return html`<textarea
            id="control"
            spellcheck="false"
            .value=${this._text}
            aria-describedby=${this.describedBy}
            aria-invalid=${this._invalid || this.error ? 'true' : nothing}
            @input=${(e: Event) => {
                const text = (e.target as HTMLTextAreaElement).value;
                const parsed = parseStructured(text);
                this._draft = text;
                this.value = parsed.ok ? parsed.value : text;
                this.emitValueChanged(this.value);
            }}
        ></textarea>`;
    }
}

defineElement('ha-ws-structured-field', HaStructuredField);
