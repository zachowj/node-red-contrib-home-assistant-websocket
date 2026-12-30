// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

// the value type labels are translated as the module loads
vi.hoisted(() => vi.stubGlobal('RED', { _: (id: string) => id }));

vi.mock('../../../../src/editor/ha', () => ({
    default: { setup: vi.fn(), labelStyle: vi.fn() },
    NodeCategory: { HomeAssistant: 'home_assistant' },
    NodeColor: { HaBlue: '#41BDF5' },
}));

describe('device editor', () => {
    it('has the colour of the other nodes', async () => {
        const { default: DeviceEditor } =
            await import('../../../../src/nodes/device/editor');

        expect(DeviceEditor.color).toBe('#41BDF5');
    });

    it('validates selector and legacy capability shapes', async () => {
        const { default: DeviceEditor } =
            await import('../../../../src/nodes/device/editor');
        const validate = DeviceEditor.defaults.capabilities.validate as (
            v: unknown,
        ) => boolean;

        expect(
            validate([
                { name: 'destination', type: 'select', value: ['1/1/1'] },
                { name: 'incoming', type: 'boolean', value: false },
                { name: 'level', type: 'number', value: 0 },
                { name: 'label', type: 'text', value: 'hi' },
                { name: 'hold', type: 'duration', value: { minutes: 5 } },
                {
                    name: 'for',
                    type: 'positive_time_period_dict',
                    value: 5,
                },
            ]),
        ).toBe(true);
        expect(
            validate([{ name: 'level', type: 'number', value: 'bad' }]),
        ).toBe(false);
        expect(
            validate([
                { name: 'hold', type: 'duration', value: { minutes: -1 } },
            ]),
        ).toBe(false);
    });
});
