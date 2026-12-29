import '../NRTypedInput/NRTypedInput.js';

import { html } from 'lit';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import {
    NREditableList,
    type RenderItem,
} from '../NREditableList/NREditableList.js';

export interface EntityAttribute {
    property: string;
    value: string;
    /** A typed input type; a stored one that isn't offered is kept. */
    valueType: string;
}

const VALUE_TYPES = [
    'str',
    'num',
    'bool',
    'date',
    'jsonata',
    'msg',
    'flow',
    'global',
];

/**
 * The attributes of an entity: an `ha-ws-editable-list` with a key input and a
 * typed value per row. `value` is the attributes as typed; nothing is trimmed
 * or dropped. `label` names the list and each key input. The rest is the
 * editable list's.
 *
 * Fires `change` `{value}` with the new array, on user input only.
 *
 * Tag: `<ha-ws-attribute-list>`
 */
export class HaAttributeList extends NREditableList<EntityAttribute> {
    override createItem = (): EntityAttribute => ({
        property: '',
        value: '',
        valueType: 'str',
    });

    override renderItem: RenderItem<EntityAttribute> = (
        item,
        _index,
        update,
    ) => html`
        <input
            type="text"
            aria-label=${this.label}
            autocomplete="off"
            .value=${item.property}
            @input=${(e: InputEvent) =>
                update({
                    ...item,
                    property: (e.currentTarget as HTMLInputElement).value,
                })}
        />
        <ha-ws-typed-input
            label=${t('common.value')}
            style="flex: 1"
            .types=${VALUE_TYPES}
            .value=${item.value}
            .type=${item.valueType}
            @value-changed=${(
                e: CustomEvent<{ type: string; value: string }>,
            ) =>
                update({
                    ...item,
                    value: e.detail.value,
                    valueType: e.detail.type,
                })}
        ></ha-ws-typed-input>
    `;
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-attribute-list': HaAttributeList;
    }
}

defineElement('ha-ws-attribute-list', HaAttributeList);
