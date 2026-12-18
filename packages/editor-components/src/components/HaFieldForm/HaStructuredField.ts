import '../NRTypedInput/NRTypedInput.js';

import { html, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import {
    formatStructured,
    jsonTextToStr,
    parseStructured,
    strToJsonText,
    type StructuredType,
    strValue,
} from '../../utils/field-values.js';
import { FormRow } from '../FormRow/FormRow.js';

const STRUCTURED_TYPES = ['json'];
const OBJECT_TYPES = ['str', 'json'];

/**
 * A row for a structured value (an object, list or other JSON), edited as JSON
 * in a typed input, with its JSON editor. `value` is the parsed value; cleared
 * text is `undefined`. Text that does not parse is kept as typed, as a string,
 * so nothing is dropped; the typed input marks it invalid and the host shows
 * the message through `error`.
 *
 * With `allowString` (an `object` selector) the type can also be `str`: the
 * text is then the value as a string. A stored string starts on `str`.
 *
 * Tag: `<ha-ws-structured-field>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaStructuredField extends FormRow {
    @property() value: unknown = {};

    /** Offer `str` next to `json`, for a value that may be a plain string. */
    @property({ type: Boolean, attribute: 'allow-string' })
    allowString = false;

    /** The type the user picked; until then it follows `value`. */
    @state() private _mode?: StructuredType;

    /** The last value this row set itself; any other `value` is the host's. */
    private _own: unknown;

    protected willUpdate(changed: PropertyValues) {
        super.willUpdate(changed);
        if (changed.has('value') && this.value !== this._own) {
            // a value the host set: the type follows it again
            this._mode = undefined;
            this._draft = undefined;
        }
    }

    private get _type(): StructuredType {
        if (!this.allowString) return 'json';
        return this._mode ?? (typeof this.value === 'string' ? 'str' : 'json');
    }

    /** What the user has typed, while it stands for `value`. */
    @state() private _draft?: string;

    private get _text(): string {
        if (this._type === 'str') {
            return typeof this.value === 'string'
                ? this.value
                : formatStructured(this.value);
        }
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
            .types=${this.allowString ? OBJECT_TYPES : STRUCTURED_TYPES}
            type=${this._type}
            allow-blank
            .value=${this._text}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            @value-changed=${(e: CustomEvent) => {
                // the typed input's event is this row's own, below
                e.stopPropagation();
                const text = String(e.detail.value ?? '');
                const type: StructuredType =
                    this.allowString && e.detail.type === 'str'
                        ? 'str'
                        : 'json';
                const switched = type !== this._type;
                this._mode = type;
                if (type === 'str') {
                    this._draft = undefined;
                    this.value = switched
                        ? jsonTextToStr(text)
                        : strValue(text);
                } else if (switched) {
                    // a string shows as the JSON text that yields it
                    this._draft = strToJsonText(text);
                    this.value = strValue(text);
                } else {
                    const parsed = parseStructured(text);
                    this._draft = text;
                    this.value = parsed.ok ? parsed.value : text;
                }
                this._own = this.value;
                this.emitValueChanged(this.value);
            }}
        ></ha-ws-typed-input>`;
    }
}

defineElement('ha-ws-structured-field', HaStructuredField);
