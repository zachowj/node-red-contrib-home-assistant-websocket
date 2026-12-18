import '../FormRow/NRTextField.js';
import '../NREditableList/NREditableList.js';

import { css, html, LitElement, nothing } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { ValueElementMixin } from '../../utils/value-element.js';

/**
 * A list of strings: one text box per entry, with add and remove. `value` is the
 * array. A stored entry that isn't a string is shown as its text and kept until
 * the user edits that row. `type`, `prefix` and `suffix` apply to every box.
 *
 * Tag: `<ha-ws-text-list>`
 *
 * @fires value-changed - `{value}` (the array) on user input only
 */
export class HaTextList extends ValueElementMixin<typeof LitElement, unknown[]>(
    LitElement,
) {
    declare value: unknown[];

    static override styles = css`
        :host {
            display: block;
        }
    `;

    @property() label = '';
    /** The input type of each box, such as `password`. */
    @property() type = 'text';
    @property() prefix = '';
    @property() suffix = '';

    constructor() {
        super();
        // a value set before the element was defined is already in place
        if (!this.value) this.value = [];
    }

    private _onChange(event: CustomEvent<{ value: unknown[] }>) {
        event.stopPropagation();
        this.value = event.detail.value;
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: this.value },
                bubbles: true,
                composed: true,
            }),
        );
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    private _renderRow = (
        item: unknown,
        index: number,
        update: (item: unknown) => void,
    ) =>
        html`<ha-ws-text-field
            bare
            .label=${`${this.label} ${index + 1}`}
            .type=${this.type}
            .prefix=${this.prefix}
            .suffix=${this.suffix}
            .value=${typeof item === 'string' ? item : String(item ?? '')}
            @value-changed=${(e: CustomEvent) => update(e.detail.value)}
        ></ha-ws-text-field>`;

    override render() {
        // a new `renderItem` each time, so that the rows follow the props
        // the field's own label shows beside it, so the list has no title
        return html`<div role="group" aria-label=${this.label || nothing}>
            <ha-ws-editable-list
                .value=${this.value}
                .createItem=${() => ''}
                .renderItem=${(
                    item: unknown,
                    index: number,
                    update: (item: unknown) => void,
                ) => this._renderRow(item, index, update)}
                @change=${this._onChange}
            ></ha-ws-editable-list>
        </div>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-text-list': HaTextList;
    }
}

defineElement('ha-ws-text-list', HaTextList);
