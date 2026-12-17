import { css, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import {
    buildDuration,
    durationDays,
    formatDuration,
} from '../../utils/field-values.js';
import { t } from '../../utils/translate.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';

/**
 * A duration row: one `hh:mm:ss` box (`hh:mm:ss.mmm` with `enable-millisecond`, and
 * a leading `-` with `allow-negative`), and a days box only with `enable-day`.
 * `value` is `{ hours, minutes, seconds }` (and `days`, `milliseconds`). A value it can't show
 * is kept until the user types a valid one.
 *
 * Tag: `<ha-ws-duration-field>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaDurationField extends FormRow {
    static override styles = [
        formRowStyles,
        css`
            .parts {
                display: flex;
                gap: 4px;
            }
            .days {
                flex: 0 0 90px;
            }
        `,
    ];

    @property() value: unknown = {};
    @property({ type: Boolean, attribute: 'enable-day' }) enableDay = false;
    /** Shows and takes `.mmm` after the seconds. */
    @property({ type: Boolean, attribute: 'enable-millisecond' })
    enableMillisecond = false;

    /** Takes a leading minus (and negative days). */
    @property({ type: Boolean, attribute: 'allow-negative' })
    allowNegative = false;

    /** What the user typed while it isn't a duration yet. */
    @state() private _draft?: string;

    protected override readonly labelFor = 'control';

    private get _options() {
        return {
            milliseconds: this.enableMillisecond,
            negative: this.allowNegative,
        };
    }

    private get _text(): string {
        return this._draft ?? formatDuration(this.value, this._options) ?? '';
    }

    private get _days(): number {
        return durationDays(this.value, this.allowNegative) ?? 0;
    }

    private get _zero(): string {
        return this.enableMillisecond ? '00:00:00.000' : '00:00:00';
    }

    private _commit(text: string, days: number) {
        const next = buildDuration(
            text,
            this.enableDay ? days : undefined,
            this._options,
        );
        if (!next) {
            this._draft = text;
            return;
        }
        this._draft = undefined;
        this.value = next;
        this.emitValueChanged(next);
    }

    protected renderControl() {
        const bad = this._draft !== undefined;
        return html`<div class="parts">
            ${
                this.enableDay
                    ? html`<input
                          class="days"
                          type="number"
                          min=${this.allowNegative ? nothing : '0'}
                          aria-label=${t('fieldForm.days')}
                          .value=${String(this._days)}
                          @input=${(e: Event) =>
                              this._commit(
                                  this._text || this._zero,
                                  Number((e.target as HTMLInputElement).value),
                              )}
                      />`
                    : nothing
            }
            <input
                id="control"
                type="text"
                placeholder=${this.enableMillisecond ? 'hh:mm:ss.mmm' : 'hh:mm:ss'}
                .value=${this._text}
                aria-invalid=${bad ? 'true' : nothing}
                aria-describedby=${this.describedBy}
                @input=${(e: Event) =>
                    this._commit(
                        (e.target as HTMLInputElement).value,
                        this._days,
                    )}
            />
        </div>`;
    }
}

defineElement('ha-ws-duration-field', HaDurationField);
