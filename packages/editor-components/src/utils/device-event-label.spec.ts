import { describe, expect, it, vi } from 'vitest';

import { deviceEventLabel } from './device-event-label.js';

const event = {
    device_id: 'd1',
    domain: 'zha',
    type: 'press',
    subtype: 'turn_on',
};
const options = { entityName: () => 'Lamp', onError: vi.fn() };
const key = 'component.zha.device_automation.trigger';

describe('deviceEventLabel', () => {
    it('gives the raw subtype and type without a translation', () => {
        expect(deviceEventLabel('trigger', event, {}, options)).toBe(
            '"turn_on" press',
        );
        expect(
            deviceEventLabel(
                'trigger',
                { ...event, subtype: undefined },
                {},
                options,
            ),
        ).toBe('press');
    });

    it('fills the translation of its kind', () => {
        const translations = {
            [`${key}_type.press`]: '{entity_name}: "{subtype}" held',
            [`${key}_subtype.turn_on`]: 'On button',
        };

        expect(deviceEventLabel('trigger', event, translations, options)).toBe(
            'Lamp: "On button" held',
        );
        expect(deviceEventLabel('action', event, translations, options)).toBe(
            '"turn_on" press',
        );
    });

    it('keeps the raw subtype without its translation', () => {
        expect(
            deviceEventLabel(
                'trigger',
                event,
                { [`${key}_type.press`]: '{subtype} held' },
                options,
            ),
        ).toBe('turn_on held');
    });

    it('leaves a placeholder that fails and reports it', () => {
        const onError = vi.fn();
        const error = new Error('no registry');

        expect(
            deviceEventLabel(
                'trigger',
                event,
                { [`${key}_type.press`]: '{entity_name} pressed' },
                {
                    entityName: () => {
                        throw error;
                    },
                    onError,
                },
            ),
        ).toBe('{entity_name} pressed');
        expect(onError).toHaveBeenCalledWith(error);
    });
});
