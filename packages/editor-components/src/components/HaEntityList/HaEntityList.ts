import '../HaSelector/HaEntitySelector.js';

import { html } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import type { RenderItem } from '../NREditableList/NREditableList.js';
import { NRRequiredList } from '../NREditableList/NRRequiredList.js';

/**
 * A list of entity ids: an `ha-ws-editable-list` with an entity picker per row.
 * `value` is the ids as picked or typed; nothing is trimmed or dropped.
 *
 * `domain` limits what the pickers offer (space-separated), `serverId`
 * (`server-id`) says whose entities they show, and `item-label`, already
 * translated, names each one, "Entity" without it. With `required`, it shows the error while no id is
 * non-blank. The rest is the editable list's.
 *
 * Fires `change` `{value}` with the new array, on user input only.
 *
 * Tag: `<ha-ws-entity-list>`
 */
export class HaEntityList extends NRRequiredList {
    @property() domain = '';
    @property({ attribute: 'item-label' }) itemLabel = '';

    override renderItem: RenderItem<string> = (
        value,
        _index,
        update,
        serverId,
    ) =>
        html`<ha-ws-entity-selector
            bare
            label=${this.itemLabel || t('common.kind.entity')}
            domain=${this.domain}
            server-id=${serverId}
            .value=${value}
            @value-changed=${(e: CustomEvent<{ value: string }>) =>
                update(e.detail.value)}
        ></ha-ws-entity-selector>`;
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-entity-list': HaEntityList;
    }
}

defineElement('ha-ws-entity-list', HaEntityList);
