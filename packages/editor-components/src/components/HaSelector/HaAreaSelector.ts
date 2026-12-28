import type { HaDataKind, HaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Area selector. Offers the areas of the server given as `server-id`, named by
 * their name or their id as the server config says, and described by their floor
 * (by their name when ids are shown), in the list and in the field.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string | string[] }` — fires when the user
 *   selects, removes or clears a value. An array when `multiple`.
 *
 * @tag ha-ws-area-selector
 */
export class HaAreaSelector extends HaRegistrySelector {
    protected override get _emptyRowLabel() {
        return t('common.addKind.area');
    }

    protected override readonly _kinds: readonly HaDataKind[] = [
        'areas',
        'floors',
    ];

    protected override _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined {
        const byId = source.displayMode(serverId, 'area') === 'id';

        const floors = new Map(
            source
                .get(serverId, 'floors')
                ?.map(({ floor_id: floorId, name }) => [floorId, name]),
        );

        return source
            .get(serverId, 'areas')
            ?.map(({ area_id: id, name, floor_id: floorId }) =>
                byId
                    ? { value: id, label: id, description: name }
                    : {
                          value: id,
                          label: name,
                          description: floors.get(floorId ?? ''),
                      },
            );
    }

    protected override _detailOf(_id: string, item?: HaSelectorItem) {
        return item?.description;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-area-selector': HaAreaSelector;
    }
}

defineElement('ha-ws-area-selector', HaAreaSelector);
