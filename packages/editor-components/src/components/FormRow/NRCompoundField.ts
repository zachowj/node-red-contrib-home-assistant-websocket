import { css, html, PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { errorBorderColor, formRowStyles } from './form-row-styles.js';
import { FormRow } from './FormRow.js';

/**
 * One row with several controls, as a `role="group"` labelled by the row label.
 *
 * The controls are the element's children, so they stay in the light DOM where
 * Node-RED can fill them by id. Each needs its own accessible name. The row
 * sets `aria-invalid` and `aria-required` on those children, or only on
 * `markedControl` when the two are about one of them; the error and helper
 * describe the group, as ids can't point into its shadow root.
 *
 * The row passes its `label` to each child that has a `label` property and no
 * label of its own, so a control that needs another name sets one.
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

            /* Node-RED's page CSS wins over these; they cover its absence */
            ::slotted(input:not([type='checkbox'])),
            ::slotted(select) {
                box-sizing: border-box;
                height: 34px;
                border: 1px solid
                    var(
                        --nrwc-border-color,
                        var(--red-ui-form-input-border-color, #ccc)
                    );
                border-radius: 4px;
            }

            ::slotted(input:focus),
            ::slotted(select:focus) {
                border-color: var(
                    --nrwc-focus-ring-color,
                    var(
                        --red-ui-form-input-focus-color,
                        rgba(85, 150, 230, 0.8)
                    )
                );
            }

            /* \`joined\`: the controls as one, such as a type and its value */
            :host([joined]) .group {
                gap: 0;
            }

            :host([joined]) ::slotted(:not(:last-child)) {
                border-start-end-radius: 0 !important;
                border-end-end-radius: 0 !important;
            }

            /* a control's own field reads this: its border is out of reach */
            :host([joined]) ::slotted(:not(:first-child)) {
                margin-inline-start: -1px !important;
                --nrwc-field-start-radius: 0;
            }

            ::slotted([aria-invalid='true']) {
                border-color: ${errorBorderColor} !important;
            }
        `,
    ];

    /** The one child that `required` and `error` are about; unset, all. */
    @property({ attribute: false }) markedControl?: Element;

    /** The label this row gave each child, so it replaces only its own. */
    private readonly _given = new WeakMap<Element, string>();

    /** Attributes this row added, so it removes only its own. */
    private readonly _marked = new WeakMap<Element, Set<string>>();

    private get _controls(): Element[] {
        const slot =
            this.renderRoot.querySelector<HTMLSlotElement>('slot') ?? undefined;
        return slot?.assignedElements() ?? [];
    }

    protected override get focusTarget() {
        return this._controls[0] ?? null;
    }

    private _nameControls() {
        for (const control of this._controls) {
            if (!('label' in control)) continue;
            const given = this._given.get(control);
            if (control.label && control.label !== given) continue;
            control.label = this.label;
            this._given.set(control, this.label);
        }
    }

    private _setUpControls() {
        this._nameControls();
        this._markControls();
    }

    private _markControls() {
        const states = {
            'aria-invalid': !!this.error,
            'aria-required': this.required,
        };
        for (const control of this._controls) {
            const added = this._marked.get(control) ?? new Set<string>();
            this._marked.set(control, added);
            const marked =
                !this.markedControl || control === this.markedControl;
            for (const [name, state] of Object.entries(states)) {
                const on = marked && state;
                if (on && !control.hasAttribute(name)) {
                    control.setAttribute(name, 'true');
                    added.add(name);
                } else if (!on && added.delete(name)) {
                    control.removeAttribute(name);
                }
            }
        }
    }

    protected override updated(changed: PropertyValues) {
        super.updated(changed);
        this._setUpControls();
    }

    protected renderControl() {
        return html`<div
            class="group"
            role="group"
            aria-labelledby="label"
            aria-describedby=${this.describedBy}
        >
            <slot @slotchange=${this._setUpControls}></slot>
        </div>`;
    }
}

defineElement('ha-ws-compound-field', NRCompoundField);
