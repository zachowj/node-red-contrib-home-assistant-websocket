import type { HaDevice } from '../data/ha-data-source.js';

/** A device's name: the user's, else its own. */
export function deviceName(device?: HaDevice): string | undefined {
    return device?.name_by_user || device?.name || undefined;
}

/**
 * The area a device is in, as Home Assistant has it: its own, else its parent
 * device's.
 */
export function deviceAreaLookup(
    devices: readonly HaDevice[],
): (deviceId?: string | null) => string | undefined {
    const byId = new Map(devices.map((device) => [device.id, device]));
    return (deviceId) => {
        const device = byId.get(deviceId ?? '');
        return (
            device?.area_id ||
            byId.get(device?.parent_device_id ?? '')?.area_id ||
            undefined
        );
    };
}
