import type { HaDataKind, HaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { deviceAreaLookup, deviceName } from '../../utils/device-area.js';
import { t } from '../../utils/translate.js';
import {
    HaRegistrySelector,
    type HaSelectorItem,
} from './HaRegistrySelector.js';

/**
 * Device selector. Offers the devices of the server given as `server-id`, named
 * by their name or their id as the server config says, and described by their
 * area, or else the hub they connect through, in the list and in the field.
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
        const labelById = source.displayMode(serverId, 'device') === 'id';
        const areaOf = deviceAreaLookup(devices);
        const areaName = (id: string) => areas.get(areaOf(id) ?? '');
        const byDeviceId = new Map(
            devices.map((device) => [device.id, device]),
        );
        /** Where a device with no area is reached from. */
        const hubName = (viaId?: string | null) => {
            const hub = byDeviceId.get(viaId ?? '');
            if (!hub) return undefined;
            return [areaName(hub.id), deviceName(hub) ?? hub.id]
                .filter(Boolean)
                .join(' › ');
        };

        return devices.map((device) => ({
            value: device.id,
            label: labelById ? device.id : (deviceName(device) ?? device.id),
            description: areaName(device.id) ?? hubName(device.via_device_id),
        }));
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
