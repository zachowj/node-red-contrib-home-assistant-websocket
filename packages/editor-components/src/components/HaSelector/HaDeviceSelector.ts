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
 * area.
 *
 * ## Events
 *
 * - `value-changed` → `{ value: string | string[] }` — fires when the user
 *   selects, removes or clears a value. An array when `multiple`.
 *
 * @tag ha-ws-device-selector
 */
export class HaDeviceSelector extends HaRegistrySelector {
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
        const areaList = source.get(serverId, 'areas');
        const areas = new Map(
            areaList?.map(({ area_id: areaId, name }) => [areaId, name]),
        );
        // until the areas arrive, a device's area is unknown, not missing
        const areaName = (areaId?: string | null) =>
            areaId && !areaList
                ? undefined
                : (areas.get(areaId ?? '') ?? t('picker.noArea'));
        const byId = source.displayMode(serverId, 'device') === 'id';

        return devices.map(
            ({ id, name, name_by_user: userName, area_id: areaId }) => ({
                value: id,
                label: byId ? id : userName || name || id,
                description: areaName(areaId),
            }),
        );
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-device-selector': HaDeviceSelector;
    }
}

defineElement('ha-ws-device-selector', HaDeviceSelector);
