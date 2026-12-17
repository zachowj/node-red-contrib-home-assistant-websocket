import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import ClientEvents from '../../../../src/common/events/ClientEvents';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import Comms from '../../../../src/nodes/config-server/Comms';

describe('Comms entities', () => {
    const publish = vi.fn();
    const comms = () =>
        new Comms('srv', mock<HomeAssistant>(), mock<ClientEvents>());

    beforeEach(() => {
        publish.mockReset();
        setRED({ comms: { publish } } as any);
    });

    it('publishes supported_color_modes, which light field filters read', () => {
        comms().onStatesLoaded({
            'light.night_light': {
                entity_id: 'light.night_light',
                state: 'off',
                attributes: {
                    friendly_name: 'Night Light',
                    supported_features: 0,
                    supported_color_modes: ['color_temp', 'xy'],
                    brightness: 10,
                },
            },
        } as any);

        expect(publish).toHaveBeenCalledWith(
            'homeassistant/entities/srv',
            {
                'light.night_light': {
                    entity_id: 'light.night_light',
                    state: 'off',
                    attributes: expect.objectContaining({
                        supported_color_modes: ['color_temp', 'xy'],
                    }),
                },
            },
            true,
        );
        const sent = publish.mock.calls[0][1]['light.night_light'];
        expect(sent.attributes).not.toHaveProperty('brightness');
    });

    it('publishes supported_color_modes for a changed state', () => {
        vi.useFakeTimers();
        try {
            comms().onStateChanged({
                entity_id: 'light.night_light',
                event: {
                    new_state: {
                        entity_id: 'light.night_light',
                        state: 'on',
                        attributes: {
                            supported_color_modes: ['color_temp', 'xy'],
                            brightness: 200,
                        },
                    },
                },
            } as any);

            vi.advanceTimersByTime(1000);

            expect(publish).toHaveBeenCalledTimes(1);
            const [topic, entities] = publish.mock.calls[0];
            expect(topic).toBe('homeassistant/entity/srv');
            expect(entities[0].attributes).toEqual({
                device_class: undefined,
                friendly_name: undefined,
                icon: undefined,
                supported_features: undefined,
                supported_color_modes: ['color_temp', 'xy'],
            });
        } finally {
            vi.useRealTimers();
        }
    });
});
