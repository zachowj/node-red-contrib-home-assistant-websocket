import type {
    DeviceEvent,
    DeviceKind,
    HaDataSource,
} from '@ha-websocket/editor-components/ha-data-source';

import { adminGet } from './node-red/requests';

const ROUTES = {
    action: {
        events: 'deviceActions',
        capabilities: 'deviceActionCapabilities',
    },
    trigger: {
        events: 'deviceTriggers',
        capabilities: 'deviceTriggerCapabilities',
    },
} as const satisfies Record<DeviceKind, object>;

interface Answer<T> {
    success: boolean;
    data: T;
    message?: string;
}

/** Not cached: a device's automations change with its entities. */
async function fetchDeviceData<T>(
    route: string,
    serverId: string,
    params: Record<string, string>,
): Promise<T> {
    const answer = await adminGet<Answer<T>>(
        `homeassistant/${route}/${serverId}`,
        params,
    ).catch(() => {
        throw new Error();
    });
    if (!answer.success) throw new Error(answer.message);
    return answer.data;
}

export const getDeviceEvents: HaDataSource['deviceEvents'] = (
    serverId,
    kind,
    deviceId,
) => fetchDeviceData(ROUTES[kind].events, serverId, { deviceId });

export const getDeviceCapabilities: HaDataSource['deviceCapabilities'] = (
    serverId: string,
    kind: DeviceKind,
    event: DeviceEvent,
) =>
    fetchDeviceData(ROUTES[kind].capabilities, serverId, {
        event: JSON.stringify(event),
    });
