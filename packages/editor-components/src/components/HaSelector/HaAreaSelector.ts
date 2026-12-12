import type { HaDataKind, HaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Area selector. Offers the areas of the server given as `server-id`, named by
 * their name or their id as the server config says.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string | string[] }` — fires when the user
 *   selects, removes or clears a value. An array when `multiple`.
 *
 * @tag ha-ws-area-selector
 */
export class HaAreaSelector extends HaRegistrySelector {
    protected override readonly _kinds: readonly HaDataKind[] = ['areas'];

    protected override _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined {
        const byId = source.displayMode(serverId, 'area') === 'id';

        return source
            .get(serverId, 'areas')
            ?.map(({ area_id: id, name }) =>
                byId
                    ? { value: id, label: id, description: name }
                    : { value: id, label: name, description: id },
            );
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-area-selector': HaAreaSelector;
    }
}

defineElement('ha-ws-area-selector', HaAreaSelector);
