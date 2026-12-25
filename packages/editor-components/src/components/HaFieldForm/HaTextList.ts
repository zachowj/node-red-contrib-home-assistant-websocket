import '../FormRow/NRTextField.js';

import { html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { HaListField } from './HaListField.js';

/** A single value, as an imported action may hold, is one row. */
function asList(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    return typeof value === 'number' || (typeof value === 'string' && value)
        ? [value]
        : [];
}

/**
 * A list of strings: one text box per entry, with add and remove. `value` is the
 * array; a single string or number shows as one row and stays as it is until the
 * user edits the list. A stored entry that isn't a string is shown as its text and kept until
 * the user edits that row. `type`, `prefix` and `suffix` apply to every box.
 *
 * Tag: `<ha-ws-text-list>`
 *
 * @fires value-changed - `{value}` (the array) on user input only
 */
export class HaTextList extends HaListField {
    /** The input type of each box, such as `password`. */
    @property() type = 'text';
    @property() prefix = '';
    @property() suffix = '';

    constructor() {
        super();
        // a value set before the element was defined is already in place
        if (!this.value) this.value = [];
    }

    protected toRows(value: unknown) {
        return asList(value);
    }

    protected createItem() {
        return '';
    }

    protected renderRow(
        item: unknown,
        index: number,
        update: (item: unknown) => void,
    ) {
        return html`<ha-ws-text-field
            bare
            .label=${`${this.label} ${index + 1}`}
            .type=${this.type}
            .prefix=${this.prefix}
            .suffix=${this.suffix}
            .value=${typeof item === 'string' ? item : String(item ?? '')}
            @value-changed=${(e: CustomEvent) => update(e.detail.value)}
        ></ha-ws-text-field>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-text-list': HaTextList;
    }
}

defineElement('ha-ws-text-list', HaTextList);
