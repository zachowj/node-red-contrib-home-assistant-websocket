import * as haServer from '../../../editor/haserver';
import { i18n } from '../../../editor/i18n';

export enum DeviceEndpoint {
    DeviceActionCapabilities = 'deviceActionCapabilities',
    DeviceActions = 'deviceActions',
    DeviceTriggerCapabilities = 'deviceTriggerCapabilities',
    DeviceTriggers = 'deviceTriggers',
}

/**
 * Fetches device data from the specified endpoint.
 *
 * @template T - The type of the data to be fetched.
 * @param {DeviceEndpoint} endpoint - The endpoint to fetch the data from.
 * @param {Record<string, unknown>} data - The data to be sent with the request.
 * @param {string} errorKey - The key used to retrieve the error message.
 * @returns {Promise<T>} - A promise that resolves to the fetched data.
 * @throws {Error} - If an error occurs during the fetch operation.
 */
export async function fetchDeviceData<T>(
    endpoint: DeviceEndpoint,
    data: Record<string, unknown>,
    errorKey: string,
): Promise<T> {
    const response = await haServer
        .fetch<{
            success: boolean;
            data: T;
            message?: string;
        }>(endpoint, data)
        .catch((e) => {
            throw new Error(`${i18n(errorKey)} ${e.message ?? ''}`);
        });

    if (!response.success) {
        throw new Error(`${i18n(errorKey)} ${response.message}`);
    }

    return response.data;
}
