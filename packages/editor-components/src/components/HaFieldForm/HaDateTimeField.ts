import { html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import {
    fromDatetimeLocal,
    normalizeTime,
    toDatetimeLocal,
} from '../../utils/field-values.js';
import { FormRow } from '../FormRow/FormRow.js';

export type DateTimeKind = 'date' | 'time' | 'datetime';

/**
 * A date, time or date-and-time input row. `value` is Home Assistant's text
 * (`YYYY-MM-DD`, `HH:MM:SS`, `YYYY-MM-DD HH:MM:SS`). A value the input can't
 * show (a template) is kept until the user picks another.
 *
 * Tag: `<ha-ws-datetime-field>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaDateTimeField extends FormRow {
    @property() kind: DateTimeKind = 'date';
    @property() value: unknown = '';

    protected override readonly labelFor = 'control';

    private get _shown(): string {
        const text = typeof this.value === 'string' ? this.value : '';
        if (this.kind === 'datetime') return toDatetimeLocal(this.value);
        if (this.kind === 'time') return normalizeTime(text);
        return text;
    }

    private _onInput(event: Event) {
        const text = (event.target as HTMLInputElement).value;
        this.value =
            this.kind === 'datetime'
                ? fromDatetimeLocal(text)
                : this.kind === 'time'
                  ? normalizeTime(text)
                  : text;
        this.emitValueChanged(this.value);
    }

    protected renderControl() {
        const type = this.kind === 'datetime' ? 'datetime-local' : this.kind;
        return html`<input
            id="control"
            type=${type}
            step=${this.kind === 'date' ? '' : '1'}
            .value=${this._shown}
            aria-describedby=${this.describedBy}
            aria-invalid=${this.invalid}
            @input=${this._onInput}
        />`;
    }
}

defineElement('ha-ws-datetime-field', HaDateTimeField);
