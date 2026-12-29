import '../NRSelect/NRSelect.js';

import { css, html, nothing } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import type { NRSelectItem } from '../NRSelect/NRSelect.js';
import { errorBorderColor, formRowStyles } from './form-row-styles.js';
import { FormRow } from './FormRow.js';

/**
 * A select row: `<ha-ws-select>` with a label. Its options are its `<option>`
 * children, which are followed as they change (a translation, say), so tray HTML
 * with a `value` to bind needs no code.
 *
 * A `value` that is not among the options is kept and shown as it is, also an
 * empty one: unlike a `<select>`, the row never picks its first option by
 * itself.
 *
 * An option's `data-icon`, an inline SVG string, is shown before its label.
 *
 * Tag: `<ha-ws-select-field>`
 *
 * @fires value-changed - `{value}` when the user picks another option
 * @fires change - with it, for Node-RED's validation
 */
export class NRSelectField extends ValueElementMixin(FormRow) {
    static override shadowRootOptions: ShadowRootInit = {
        ...FormRow.shadowRootOptions,
        delegatesFocus: true,
    };

    static override styles = [
        formRowStyles,
        css`
            ha-ws-select {
                width: 100%;
            }

            :host(.input-error) ha-ws-select::part(button),
            ha-ws-select.invalid::part(button) {
                border-color: ${errorBorderColor};
            }
        `,
    ];

    @property({ type: Boolean, reflect: true }) disabled = false;

    // the options are not rendered, so nothing else says when they change
    private readonly _options = new MutationObserver(() =>
        this.requestUpdate(),
    );

    override connectedCallback() {
        super.connectedCallback();
        this._options.observe(this, {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['value', 'label', 'data-icon'],
        });
        this.requestUpdate();
    }

    override disconnectedCallback() {
        super.disconnectedCallback();
        this._options.disconnect();
    }

    private get _items(): NRSelectItem[] {
        return Array.from(
            this.querySelectorAll<HTMLOptionElement>(':scope > option'),
            ({ value, label, dataset }) => ({
                value,
                label,
                icon: dataset.icon,
            }),
        );
    }

    private _onPick(event: CustomEvent<{ value: string }>) {
        // it would leave the shadow root beside this row's own
        event.stopPropagation();
        this.value = event.detail.value;
        this.emitValueChanged(this.value);
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    protected renderControl() {
        const messages = [this.error, this.helper].filter(Boolean).join(' ');
        return html`<ha-ws-select
            id="control"
            class=${this.error ? 'invalid' : nothing}
            .items=${this._items}
            .value=${String(this.value ?? '')}
            .label=${this.label}
            .description=${messages}
            .invalid=${!!this.error}
            .required=${this.required}
            ?disabled=${this.disabled}
            show-label
            @value-changed=${this._onPick}
        ></ha-ws-select>`;
    }
}

defineElement('ha-ws-select-field', NRSelectField);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-select-field': NRSelectField;
    }
}
