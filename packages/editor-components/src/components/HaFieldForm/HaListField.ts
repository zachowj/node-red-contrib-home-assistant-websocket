import '../NREditableList/NREditableList.js';

import { css, html, LitElement, nothing, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';

import { ValueElementMixin } from '../../utils/value-element.js';

/**
 * The base of the field form's lists: a control per row on
 * `<ha-ws-editable-list>`. `value` is stored as it was given until the user
 * edits the list, and is an array from then on.
 *
 * @fires value-changed - `{value}` (the array) on user input only
 */
export abstract class HaListField extends ValueElementMixin<
    typeof LitElement,
    unknown
>(LitElement) {
    declare value: unknown;

    static override styles = css`
        :host {
            display: block;
        }
    `;

    @property() label = '';

    /** The array the list is bound to: a new one would rebuild every row. */
    private _rows: unknown[] = [];
    /** The `value` that `_rows` belongs to. */
    private _rowsFor?: unknown;

    /** The rows a stored `value` shows as. */
    protected abstract toRows(value: unknown): unknown[];

    /** The item a new row starts with. */
    protected abstract createItem(): unknown;

    protected abstract renderRow(
        item: unknown,
        index: number,
        update: (item: unknown) => void,
    ): TemplateResult;

    protected override willUpdate() {
        if (this.value === this._rowsFor) return;
        this._rowsFor = this.value;
        this._rows = this.toRows(this.value);
    }

    private _onChange(event: CustomEvent<{ value: unknown[] }>) {
        event.stopPropagation();
        const { value } = event.detail;
        // the list's own array is what it stays bound to
        this._rows = this._rowsFor = value;
        this.value = value;
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    override render() {
        // a new `renderItem` each time, so that the rows follow the props
        // the field's own label shows beside it, so the list has no title
        return html`<div role="group" aria-label=${this.label || nothing}>
            <ha-ws-editable-list
                .value=${this._rows}
                .createItem=${() => this.createItem()}
                .renderItem=${(
                    item: unknown,
                    index: number,
                    update: (item: unknown) => void,
                ) => this.renderRow(item, index, update)}
                @change=${this._onChange}
            ></ha-ws-editable-list>
        </div>`;
    }
}
