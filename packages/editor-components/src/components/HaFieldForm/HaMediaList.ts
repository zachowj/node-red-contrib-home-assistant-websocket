import './HaMediaField.js';

import { html } from 'lit';

import { defineElement } from '../../utils/define-element.js';
import { mediaListIsEditable } from '../../utils/field-schema.js';
import { toList } from '../../utils/selectors.js';
import { HaListField } from './HaListField.js';

/**
 * A list of media values, for a media selector with `multiple`: one media field
 * per entry, with add and remove. `value` is the array. A stored single object
 * shows as one row and stays as it is until the user edits the list. Keys the
 * boxes don't show stay with their row. Anything but nothing, an object or a
 * list of objects is shown read-only, as `<ha-ws-media-field>` shows it.
 *
 * Tag: `<ha-ws-media-list>`
 *
 * @fires value-changed - `{value}` (the array) on user input only
 */
export class HaMediaList extends HaListField {
    protected toRows(value: unknown) {
        return toList(value);
    }

    protected createItem() {
        return {};
    }

    protected renderRow(
        item: unknown,
        index: number,
        update: (item: unknown) => void,
    ) {
        return html`<ha-ws-media-field
            bare
            label-boxes
            .label=${`${this.label} ${index + 1}`}
            .value=${item}
            @value-changed=${(e: CustomEvent) => update(e.detail.value)}
        ></ha-ws-media-field>`;
    }

    override render() {
        if (mediaListIsEditable(this.value)) return super.render();
        return html`<ha-ws-media-field
            bare
            .label=${this.label}
            .value=${this.value}
        ></ha-ws-media-field>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-media-list': HaMediaList;
    }
}

defineElement('ha-ws-media-list', HaMediaList);
