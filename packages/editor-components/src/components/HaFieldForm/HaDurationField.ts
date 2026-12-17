import '../NRSelect/NRSelect.js';

import { css, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import {
    buildDuration,
    compactDuration,
    DEFAULT_DURATION_UNIT,
    DURATION_UNITS,
    durationAmount,
    type DurationUnit,
} from '../../utils/field-values.js';
import { t } from '../../utils/translate.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';
import type { NRSelectItem } from '../NRSelect/NRSelect.js';

/**
 * A duration row: an amount box and a select of its unit (seconds, minutes,
 * hours, plus days with `enable-day` and milliseconds with
 * `enable-millisecond`). `value` is one unit, `{ minutes: 90 }`. A value it
 * can't show as one amount (`{ hours: 1, minutes: 5 }`, a template) is kept,
 * and its compact text is the box's placeholder, until the user types one.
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
            .amount {
                flex: 1 1 auto;
                min-width: 0;
            }
            ha-ws-select {
                flex: 0 0 auto;
            }
        `,
    ];

    @property() value: unknown = {};
    @property({ type: Boolean, attribute: 'enable-day' }) enableDay = false;
    @property({ type: Boolean, attribute: 'enable-millisecond' })
    enableMillisecond = false;

    /** Takes a negative amount. */
    @property({ type: Boolean, attribute: 'allow-negative' })
    allowNegative = false;

    /** The unit picked while the value holds no amount to carry it. */
    @state() private _unit?: DurationUnit;

    protected override readonly labelFor = 'control';

    protected override willUpdate(changed: Map<PropertyKey, unknown>) {
        super.willUpdate?.(changed as never);
        // a value set from outside brings its own unit
        if (changed.has('value')) this._unit = undefined;
    }

    private get _units(): DurationUnit[] {
        return DURATION_UNITS.filter(
            (unit) =>
                (unit !== 'days' || this.enableDay) &&
                (unit !== 'milliseconds' || this.enableMillisecond),
        );
    }

    private get _shown() {
        return durationAmount(this.value, this.allowNegative);
    }

    private get _currentUnit(): DurationUnit {
        return this._shown?.unit ?? this._unit ?? DEFAULT_DURATION_UNIT;
    }

    private _commit(unit: DurationUnit, text: string) {
        // an empty or half-typed box sends nothing: the stored value stays
        const amount = text.trim() === '' ? NaN : Number(text);
        if (!Number.isFinite(amount) || (!this.allowNegative && amount < 0)) {
            return;
        }
        // Home Assistant counts whole milliseconds
        if (unit === 'milliseconds' && !Number.isInteger(amount)) return;
        const next = buildDuration(unit, amount);
        this.value = next;
        this.emitValueChanged(next);
    }

    private _onUnit(e: CustomEvent<{ value: string }>) {
        e.stopPropagation();
        const unit = e.detail.value as DurationUnit;
        const amount = this._shown?.amount;
        this._unit = unit;
        // no amount to carry over: only the unit changes
        if (amount === undefined) return;
        this._commit(unit, String(amount));
    }

    protected renderControl() {
        const shown = this._shown;
        const mixed = shown ? undefined : compactDuration(this.value);
        const items: NRSelectItem[] = this._units.map((unit) => ({
            value: unit,
            label: t(`fieldForm.unit.${unit}`),
        }));
        const unit = this._currentUnit;
        // as wide as the longest unit, so the box doesn't change with the pick
        const longest = Math.max(...items.map((i) => i.label.length));
        return html`<div class="parts">
            <input
                id="control"
                class="amount"
                type="number"
                min=${this.allowNegative ? nothing : '0'}
                step=${unit === 'milliseconds' ? '1' : 'any'}
                placeholder=${mixed ?? ''}
                title=${
                    mixed
                        ? t('fieldForm.durationMixed', { value: mixed })
                        : nothing
                }
                aria-label=${this.label || t('fieldForm.durationAmount')}
                aria-describedby=${this.describedBy}
                .value=${shown?.amount === undefined ? '' : String(shown.amount)}
                @input=${(e: Event) =>
                    this._commit(unit, (e.target as HTMLInputElement).value)}
            />
            <ha-ws-select
                label=${t('fieldForm.unit.label')}
                style=${`flex: 0 0 calc(${longest}ch + 40px)`}
                ?disabled=${mixed !== undefined}
                .items=${items}
                .value=${unit}
                @value-changed=${this._onUnit}
            ></ha-ws-select>
        </div>`;
    }
}

defineElement('ha-ws-duration-field', HaDurationField);
