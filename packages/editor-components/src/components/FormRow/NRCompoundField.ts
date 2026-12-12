import { css, html, PropertyValues } from 'lit';

import { defineElement } from '../../utils/define-element.js';
import { formRowStyles } from './form-row-styles.js';
import { FormRow } from './FormRow.js';

/**
 * One row with several controls, as a `role="group"` labelled by the row label.
 *
 * The controls are the element's children, so they stay in the light DOM where
 * Node-RED can fill them by id. Each needs its own accessible name. The row
 * sets `aria-invalid` and `aria-required` on those children; the error and
 * helper describe the group, as ids can't point into its shadow root.
 *
 * Tag: `<ha-ws-compound-field>`
 */
export class NRCompoundField extends FormRow {
    static override styles = [
        formRowStyles,
        css`
            .group {
                display: flex;
                gap: 4px;
            }

            /* Outranks Node-RED's page CSS: the row owns its spacing */
            ::slotted(*) {
                min-width: 0;
                margin: 0 !important;
            }

            ::slotted([aria-invalid='true']) {
                border-color: var(
                    --red-ui-form-input-border-error-color,
                    rgb(214, 97, 95)
                ) !important;
            }
        `,
    ];

    private get _controls(): Element[] {
        const slot =
            this.renderRoot.querySelector<HTMLSlotElement>('slot') ?? undefined;
        return slot?.assignedElements() ?? [];
    }

    protected override get focusTarget() {
        return this._controls[0] ?? null;
    }

    private _markControls() {
        const states = {
            'aria-invalid': !!this.error,
            'aria-required': this.required,
        };
        for (const control of this._controls) {
            for (const [name, on] of Object.entries(states)) {
                if (on) control.setAttribute(name, 'true');
                else control.removeAttribute(name);
            }
        }
    }

    protected override updated(changed: PropertyValues) {
        super.updated(changed);
        this._markControls();
    }

    protected renderControl() {
        return html`<div
            class="group"
            role="group"
            aria-labelledby="label"
            aria-describedby=${this.describedBy}
        >
            <slot @slotchange=${this._markControls}></slot>
        </div>`;
    }
}

defineElement('ha-ws-compound-field', NRCompoundField);
