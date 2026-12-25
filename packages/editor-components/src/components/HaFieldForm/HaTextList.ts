import '../FormRow/NRTextField.js';
import '../HaPropertyCombobox/HaPropertyCombobox.js';

import { html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { nameOf, type Suggestion } from '../../utils/suggestions.js';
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
 * With `suggest` each box suggests the `items` instead, and shows the name of
 * its value.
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
    @property({ type: Boolean }) suggest = false;
    /** What to suggest; unset, there is nothing. */
    @property({ attribute: false }) items?: Suggestion[];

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
        const label = `${this.label} ${index + 1}`;
        const text = String(item ?? '');
        if (this.suggest) {
            return html`<ha-ws-property-combobox
                bare
                .label=${label}
                .items=${this.items}
                .helper=${nameOf(text, this.items)}
                .value=${text}
                @value-changed=${(e: CustomEvent) => update(e.detail.value)}
            ></ha-ws-property-combobox>`;
        }
        return html`<ha-ws-text-field
            bare
            .label=${label}
            .type=${this.type}
            .prefix=${this.prefix}
            .suffix=${this.suffix}
            .value=${text}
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
