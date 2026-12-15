import { CSSResultGroup, html, LitElement, nothing } from 'lit';
import { property } from 'lit/decorators.js';

import { formRowStyles } from './form-row-styles.js';

const FOCUSABLE = 'input, select, textarea, button, [tabindex]';

/**
 * The row shell of a lib form field: label, control, error and helper in one
 * shadow root. All strings are already translated by the node editor, and an
 * error shows only while the node editor sets `error`.
 *
 * A subclass renders its control in `renderControl()`, with `id="control"` on
 * the focusable element and `describedBy`, `invalid` and `requiredState` on the
 * matching `aria-*` attributes. A control that a label click would activate (a
 * button) takes its name through `aria-labelledby="label"` and leaves
 * `labelFor` unset; a plain input sets `labelFor` to use `<label for>`.
 *
 * With the `bare` attribute the label is hidden from view and still names the
 * control, for a control inside a compound field or a list row.
 */
export abstract class FormRow extends LitElement {
    static override styles: CSSResultGroup = formRowStyles;

    @property() label = '';
    @property() helper = '';
    @property() error = '';
    @property({ type: Boolean }) required = false;
    /** Label above the control, for places too narrow for a label column. */
    @property({ type: Boolean, reflect: true }) stacked = false;
    /** Hides the label, which still names the control. */
    @property({ type: Boolean, reflect: true }) bare = false;

    /** The id for `<label for>`; unset, a label click only focuses. */
    protected readonly labelFor?: string;

    protected abstract renderControl(): unknown;

    /** Ids of the error, then the helper. */
    protected get describedBy() {
        const ids = [this.error && 'error', this.helper && 'helper'];
        return ids.filter(Boolean).join(' ') || nothing;
    }

    protected get invalid() {
        return this.error ? 'true' : nothing;
    }

    protected get requiredState() {
        return this.required ? 'true' : nothing;
    }

    protected get focusTarget(): Element | null {
        return this.renderRoot.querySelector('#control');
    }

    private _focusControl() {
        const target = this.focusTarget as HTMLElement | null;
        if (!target) return;
        target.focus();
        // A component that doesn't delegate focus: focus inside it
        if (!target.matches(':focus-within')) {
            target.shadowRoot?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
        }
    }

    protected renderLabel() {
        return html`<label
            id="label"
            for=${this.labelFor ?? nothing}
            @click=${this.labelFor ? nothing : this._focusControl}
            >${this.label}</label
        >`;
    }

    /** Fires `value-changed` `{value}`; only for user input. */
    protected emitValueChanged(value: unknown) {
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    /** The error and helper texts that `describedBy` points at. */
    protected renderMessages() {
        return html`${
            this.error
                ? html`<div class="error" id="error">${this.error}</div>`
                : nothing
        }${
            this.helper
                ? html`<div class="helper" id="helper">${this.helper}</div>`
                : nothing
        }`;
    }

    override render() {
        return html`<div class="row">
            ${this.renderLabel()}
            <div class="control">
                ${this.renderControl()}${this.renderMessages()}
            </div>
        </div>`;
    }
}
