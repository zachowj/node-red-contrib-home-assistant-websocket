import type { HaDataKind, HaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Label selector. Offers the labels of the server given as `server-id`, named
 * by their name: a server config has no id-or-name setting for them.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string | string[] }` — fires when the user
 *   selects, removes or clears a value. An array when `multiple`.
 *
 * @tag ha-ws-label-selector
 */
export class HaLabelSelector extends HaRegistrySelector {
    protected override get _emptyRowLabel() {
        return t('common.addKind.label');
    }

    protected override readonly _kinds: readonly HaDataKind[] = ['labels'];

    protected override _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined {
        return source
            .get(serverId, 'labels')
            ?.map(({ label_id: id, name }) => ({ value: id, label: name }));
    }

    protected override _detailOf() {
        return undefined;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-label-selector': HaLabelSelector;
    }
}

defineElement('ha-ws-label-selector', HaLabelSelector);
