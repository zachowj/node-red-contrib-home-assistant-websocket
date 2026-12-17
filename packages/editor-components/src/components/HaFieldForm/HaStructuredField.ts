import '../NRTypedInput/NRTypedInput.js';

import { html } from 'lit';
import { property, state } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { formatStructured, parseStructured } from '../../utils/field-values.js';
import { FormRow } from '../FormRow/FormRow.js';

const STRUCTURED_TYPES = ['json'];

/**
 * A row for a structured value (an object, list or other JSON), edited as JSON
 * in a typed input, with its JSON editor. `value` is the parsed value; cleared
 * text is `undefined`. Text that does not parse is kept as typed, as a string,
 * so nothing is dropped; the typed input marks it invalid and the host shows
 * the message through `error`.
 *
 * Tag: `<ha-ws-structured-field>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaStructuredField extends FormRow {
    @property() value: unknown = {};

    /** What the user has typed, while it stands for `value`. */
    @state() private _draft?: string;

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

    protected renderControl() {
        return html`<ha-ws-typed-input
            id="control"
            .label=${this.label}
            .types=${STRUCTURED_TYPES}
            type="json"
            allow-blank
            .value=${this._text}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            @value-changed=${(e: CustomEvent) => {
                // the typed input's event is this row's own, below
                e.stopPropagation();
                const text = String(e.detail.value ?? '');
                const parsed = parseStructured(text);
                this._draft = text;
                this.value = parsed.ok ? parsed.value : text;
                this.emitValueChanged(this.value);
            }}
        ></ha-ws-typed-input>`;
    }
}

defineElement('ha-ws-structured-field', HaStructuredField);
