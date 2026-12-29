import { html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import type { RenderItem } from '../NREditableList/NREditableList.js';
import { NRRequiredList } from '../NREditableList/NRRequiredList.js';

/**
 * A list of typed strings: an `ha-ws-editable-list` with a text input per row.
 * `value` is the strings as typed; nothing is trimmed or dropped.
 *
 * `item-label`, already translated, names each row's input; without one they
 * take the list's `label`. With `required`, it shows the error while no string
 * is non-blank. The rest is the editable list's.
 *
 * Fires `change` `{value}` with the new array, on user input only.
 *
 * Tag: `<ha-ws-string-list>`
 */
export class HaStringList extends NRRequiredList {
    @property({ attribute: 'item-label' }) itemLabel = '';

    override renderItem: RenderItem<string> = (value, _index, update) =>
        html`<input
            type="text"
            aria-label=${this.itemLabel || this.label}
            .value=${value}
            @input=${(event: Event) =>
                update((event.target as HTMLInputElement).value)}
        />`;
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-string-list': HaStringList;
    }
}

defineElement('ha-ws-string-list', HaStringList);
