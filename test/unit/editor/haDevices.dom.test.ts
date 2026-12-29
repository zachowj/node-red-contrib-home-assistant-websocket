// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    getDeviceCapabilities,
    getDeviceEvents,
} from '../../../src/editor/haDevices';

const adminGet = vi.hoisted(() => vi.fn());

vi.mock('../../../src/editor/node-red/requests', () => ({ adminGet }));

const event = { device_id: 'd1', domain: 'zha', type: 'press' };

describe('device automation requests', () => {
    beforeEach(() => {
        adminGet.mockResolvedValue({ success: true, data: [event] });
    });
    afterEach(() => adminGet.mockReset());

    it.each([
        ['trigger', 'deviceTriggers'],
        ['action', 'deviceActions'],
    ] as const)('asks for the %s list each time', async (kind, route) => {
        await expect(getDeviceEvents('s1', kind, 'a b')).resolves.toEqual([
            event,
        ]);
        await getDeviceEvents('s1', kind, 'a b');

        expect(adminGet.mock.calls).toEqual([
            [`homeassistant/${route}/s1`, { deviceId: 'a b' }],
            [`homeassistant/${route}/s1`, { deviceId: 'a b' }],
        ]);
    });

    it.each([
        ['trigger', 'deviceTriggerCapabilities'],
        ['action', 'deviceActionCapabilities'],
    ] as const)('asks for the fields of a %s', async (kind, route) => {
        await getDeviceCapabilities('s1', kind, event);

        expect(adminGet).toHaveBeenCalledWith(`homeassistant/${route}/s1`, {
            event: JSON.stringify(event),
        });
    });

    it("rejects a refusal with Home Assistant's message", async () => {
        adminGet.mockResolvedValue({ success: false, message: 'no' });

        await expect(getDeviceEvents('s1', 'trigger', 'd1')).rejects.toThrow(
            new Error('no'),
        );
    });

    it('rejects a failed request without a message', async () => {
        adminGet.mockRejectedValue({ status: 500 });

        await expect(
            getDeviceEvents('s1', 'trigger', 'd1'),
        ).rejects.toMatchObject({ message: '' });
    });
});
