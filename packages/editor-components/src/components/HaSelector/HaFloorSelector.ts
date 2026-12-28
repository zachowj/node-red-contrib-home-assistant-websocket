import type { HaDataKind, HaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Floor selector. Offers the floors of the server given as `server-id`, named
 * by their name: a server config has no id-or-name setting for them.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string | string[] }` — fires when the user
 *   selects, removes or clears a value. An array when `multiple`.
 *
 * @tag ha-ws-floor-selector
 */
export class HaFloorSelector extends HaRegistrySelector {
    protected override get _emptyRowLabel() {
        return t('common.addKind.floor');
    }

    protected override readonly _kinds: readonly HaDataKind[] = ['floors'];

    protected override _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined {
        return source
            .get(serverId, 'floors')
            ?.map(({ floor_id: id, name }) => ({ value: id, label: name }));
    }

    protected override _detailOf() {
        return undefined;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-floor-selector': HaFloorSelector;
    }
}

defineElement('ha-ws-floor-selector', HaFloorSelector);
