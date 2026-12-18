import { css, html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';

export interface CheckboxGroupItem {
    value: string;
    label: string;
    /** The option's own value, sent as it is (a number stays a number). */
    raw?: unknown;
}

/**
 * A group of checkboxes, one per option, for a multi-select. `value` is the
 * array of ticked options in the options' order; values it holds that aren't
 * options are kept.
 *
 * Tag: `<ha-ws-checkbox-group>`
 *
 * @fires value-changed - `{value}` on user input only
 */
export class HaCheckboxGroup extends FormRow {
    static override styles = [
        formRowStyles,
        css`
            .options {
                display: flex;
                flex-direction: column;
                gap: 4px;
                padding: 4px 0;
            }
            .options label {
                display: flex;
                align-items: center;
                gap: 6px;
                width: auto;
                padding: 0;
            }
            /* a bare row hides its own label, not the options' */
            :host([bare]) .options label {
                position: static;
                width: auto;
                height: auto;
                overflow: visible;
                clip-path: none;
                white-space: normal;
            }
            input {
                margin: 0;
            }
        `,
    ];

    @property({ type: Array }) items: CheckboxGroupItem[] = [];
    @property() value: unknown = [];

    private get _ticked(): unknown[] {
        return Array.isArray(this.value) ? this.value : [];
    }

    private _toggle(option: string, on: boolean) {
        const kept = this._ticked.filter(
            (v) => !this.items.some((i) => i.value === String(v)),
        );
        const ticked = this.items
            .filter((i) =>
                i.value === option
                    ? on
                    : this._ticked.map(String).includes(i.value),
            )
            .map((i) => i.raw ?? i.value);
        this.value = [...ticked, ...kept];
        this.emitValueChanged(this.value);
    }

    protected renderControl() {
        const ticked = this._ticked.map(String);
        return html`<div class="options" role="group" aria-labelledby="label">
            ${this.items.map(
                (item) =>
                    html`<label>
                        <input
                            type="checkbox"
                            .checked=${ticked.includes(item.value)}
                            @change=${(e: Event) =>
                                this._toggle(
                                    item.value,
                                    (e.target as HTMLInputElement).checked,
                                )}
                        />
                        ${item.label}
                    </label>`,
            )}
        </div>`;
    }
}

defineElement('ha-ws-checkbox-group', HaCheckboxGroup);
