import type { HaDataKind, HaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Device selector. Offers the devices of the server given as `server-id`, named
 * by their name or their id as the server config says, and described by their
 * area, in the list and in the field.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string | string[] }` — fires when the user
 *   selects, removes or clears a value. An array when `multiple`.
 *
 * @tag ha-ws-device-selector
 */
export class HaDeviceSelector extends HaRegistrySelector {
    protected override get _emptyRowLabel() {
        return t('common.addKind.device');
    }

    protected override readonly _kinds: readonly HaDataKind[] = [
        'devices',
        'areas',
    ];

    protected override _itemsFrom(
        source: HaDataSource,
        serverId: string,
    ): HaSelectorItem[] | undefined {
        const devices = source.get(serverId, 'devices');
        if (!devices) return undefined;
        const areas = new Map(
            source
                .get(serverId, 'areas')
                ?.map(({ area_id: areaId, name }) => [areaId, name]),
        );
        const byId = source.displayMode(serverId, 'device') === 'id';

        return devices.map(
            ({ id, name, name_by_user: userName, area_id: areaId }) => ({
                value: id,
                label: byId ? id : userName || name || id,
                description: areas.get(areaId ?? ''),
            }),
        );
    }

    protected override _detailOf(_id: string, item?: HaSelectorItem) {
        return item?.description;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-device-selector': HaDeviceSelector;
    }
}

defineElement('ha-ws-device-selector', HaDeviceSelector);
