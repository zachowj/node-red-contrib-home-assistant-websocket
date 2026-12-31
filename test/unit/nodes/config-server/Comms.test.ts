import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

import { Node } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { fieldSupported } from '../../../../packages/editor-components/src/utils/field-schema';
import { stateSuggestions } from '../../../../packages/editor-components/src/utils/suggestions';
import ClientEvents from '../../../../src/common/events/ClientEvents';
import {
    INTEGRATION_LOADED,
    INTEGRATION_UNLOADED,
} from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import Websocket from '../../../../src/homeAssistant/Websocket';
import { MAX_ARRAY_LENGTH } from '../../../../src/nodes/config-server/attributeAllowlist';
import Comms from '../../../../src/nodes/config-server/Comms';

describe('Comms entities', () => {
    const publish = vi.fn();
    let ws: ReturnType<typeof mock<Websocket>>;
    let ha: ReturnType<typeof mock<HomeAssistant>>;
    // Without what it publishes as it starts
    const comms = () => {
        const instance = new Comms('srv', ha, mock<ClientEvents>());
        publish.mockClear();
        return instance;
    };
    const state = (entityId: string, attributes: Record<string, unknown>) => ({
        entity_id: entityId,
        state: 'on',
        attributes,
    });
    const published = (topic: string) =>
        publish.mock.calls.filter(([t]) => t === `homeassistant/${topic}/srv`);
    const services = {
        climate: {
            set_hvac_mode: {
                fields: {
                    hvac_mode: {
                        selector: { state: { attribute: 'hvac_mode' } },
                    },
                    fan: { selector: { state: { attribute: 'fan_mode' } } },
                },
            },
        },
        light: {
            turn_on: {
                fields: {
                    advanced_fields: {
                        fields: {
                            brightness_step: {
                                filter: {
                                    attribute: { custom_attr: ['x'] },
                                },
                            },
                        },
                    },
                },
            },
        },
    } as any;

    beforeEach(() => {
        publish.mockReset();
        ws = mock<Websocket>();
        ha = mock<HomeAssistant>({ websocket: ws });
        ws.getServices.mockReturnValue(services);
        setRED({ comms: { publish } } as any);
    });

    it('publishes what a device with no area is placed by', () => {
        comms().onDeviceRegistryUpdate([
            {
                id: 'out',
                name: 'Outlet',
                parent_device_id: 'strip',
                via_device_id: 'hub',
                sw_version: '1',
            },
        ] as any);

        expect(published('devices')[0][1]).toEqual([
            {
                id: 'out',
                name: 'Outlet',
                parent_device_id: 'strip',
                via_device_id: 'hub',
            },
        ]);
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
                    attribute_names: expect.any(Array),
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
            expect(entities[0].attribute_names).toEqual([
                'brightness',
                'supported_color_modes',
            ]);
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

    it('publishes sorted attribute_names without their values', () => {
        comms().onStatesLoaded({
            'light.a': {
                entity_id: 'light.a',
                state: 'on',
                attributes: { brightness: 10, friendly_name: 'A', color: 1 },
            },
            'sensor.b': { entity_id: 'sensor.b', state: '1', attributes: {} },
        } as any);

        const sent = publish.mock.calls[0][1];
        expect(sent['light.a'].attribute_names).toEqual([
            'brightness',
            'color',
            'friendly_name',
        ]);
        expect(sent['sensor.b'].attribute_names).toEqual([]);
        expect(sent['light.a'].attributes).not.toHaveProperty('brightness');
        expect(JSON.stringify(sent['light.a'].attributes)).not.toContain('10');
    });

    it('publishes attribute_names for a changed state', () => {
        vi.useFakeTimers();
        try {
            comms().onStateChanged({
                entity_id: 'light.a',
                event: {
                    new_state: {
                        entity_id: 'light.a',
                        state: 'on',
                        attributes: { zeta: 1, alpha: 2 },
                    },
                },
            } as any);
            vi.advanceTimersByTime(1000);

            expect(publish.mock.calls[0][1][0].attribute_names).toEqual([
                'alpha',
                'zeta',
            ]);
        } finally {
            vi.useRealTimers();
        }
    });

    describe('retained snapshot', () => {
        // Node-RED's own comms module: it keeps the published object and sends
        // it to each editor that subscribes later
        const fromNodeRed = createRequire(
            createRequire(import.meta.url).resolve('node-red'),
        );
        const runtimeComms = fromNodeRed.resolve(
            '@node-red/runtime/lib/api/comms',
        );
        const runtime = fromNodeRed(runtimeComms);
        const { events } = createRequire(runtimeComms)('@node-red/util');

        const openEditor = () => {
            const send = vi.fn();
            runtime.subscribe({
                client: { send },
                topic: 'homeassistant/entities/#',
            });
            return JSON.parse(JSON.stringify(send.mock.calls[0][1]));
        };

        const change = (
            target: Comms,
            entityId: string,
            newState: string | null,
        ) =>
            target.onStateChanged({
                entity_id: entityId,
                event: {
                    new_state:
                        newState === null
                            ? null
                            : {
                                  ...state(entityId, {}),
                                  state: newState,
                              },
                },
            } as any);

        beforeEach(() => {
            vi.useFakeTimers();
            runtime.init({ log: { trace: vi.fn(), debug: vi.fn() } });
            publish.mockImplementation((topic, data, retain) =>
                events.emit('comms', { topic, data, retain }),
            );
            return () => vi.useRealTimers();
        });

        it('gives a later editor the changed, added and removed entities', () => {
            const target = comms();
            target.onStatesLoaded({
                'x.changed': state('x.changed', {}),
                'x.removed': state('x.removed', {}),
            } as any);

            change(target, 'x.changed', 'off');
            change(target, 'x.added', 'on');
            change(target, 'x.removed', null);
            vi.advanceTimersByTime(1000);

            const snapshot = openEditor();
            expect(Object.keys(snapshot)).toEqual(['x.changed', 'x.added']);
            expect(snapshot['x.changed'].state).toBe('off');
        });

        it('publishes no new snapshot for a change', () => {
            const target = comms();
            target.onStatesLoaded({ 'x.a': state('x.a', {}) } as any);

            change(target, 'x.a', 'off');
            vi.advanceTimersByTime(1000);

            expect(published('entities')).toHaveLength(1);
        });
    });

    describe('allowlisted values', () => {
        const sentAttrs = (entityId: string) =>
            published('entities')[0][1][entityId].attributes;

        it('sends values named by filters and state selectors, and the static base', () => {
            comms().onStatesLoaded({
                'x.a': state('x.a', {
                    custom_attr: 'x',
                    hvac_modes: ['heat'],
                    fan_modes: ['low'],
                    fan_mode_list: ['hi'],
                    supported_features: 3,
                    supported_color_modes: ['xy'],
                    entity_picture: '/api/image?token=secret',
                    latitude: 1.5,
                }),
            } as any);
            const attrs = sentAttrs('x.a');
            expect(attrs).toMatchObject({
                custom_attr: 'x',
                hvac_modes: ['heat'],
                fan_modes: ['low'],
                fan_mode_list: ['hi'],
                supported_features: 3,
                supported_color_modes: ['xy'],
            });
            expect(attrs).not.toHaveProperty('entity_picture');
            expect(attrs).not.toHaveProperty('latitude');
        });

        it('sends the options of an input_select, unless there are too many', () => {
            comms().onStatesLoaded({
                'input_select.a': state('input_select.a', {
                    options: ['Empty', 'Running', 'Finished'],
                }),
                'input_select.big': state('input_select.big', {
                    options: Array.from(
                        { length: MAX_ARRAY_LENGTH + 1 },
                        (_, i) => `o${i}`,
                    ),
                }),
            } as any);
            expect(sentAttrs('input_select.a').options).toEqual([
                'Empty',
                'Running',
                'Finished',
            ]);
            expect(sentAttrs('input_select.big')).not.toHaveProperty('options');
        });

        it('sends the same values in the state-change stream', () => {
            vi.useFakeTimers();
            try {
                comms().onStateChanged({
                    entity_id: 'x.a',
                    event: {
                        new_state: state('x.a', {
                            hvac_modes: ['heat'],
                            custom_attr: 'x',
                            latitude: 1.5,
                        }),
                    },
                } as any);
                vi.advanceTimersByTime(1000);
                const attrs = published('entity')[0][1][0].attributes;
                expect(attrs).toMatchObject({
                    hvac_modes: ['heat'],
                    custom_attr: 'x',
                });
                expect(attrs).not.toHaveProperty('latitude');
            } finally {
                vi.useRealTimers();
            }
        });

        it('does not send an array of more than 200 items', () => {
            const big = Array.from({ length: 201 }, (_, i) => `s${i}`);
            const ok = Array.from({ length: 200 }, (_, i) => `s${i}`);
            comms().onStatesLoaded({
                'x.a': state('x.a', { hvac_modes: big, fan_modes: ok }),
            } as any);
            const attrs = sentAttrs('x.a');
            expect(attrs).not.toHaveProperty('hvac_modes');
            expect(attrs.fan_modes).toHaveLength(200);
        });

        it('fails to send nothing a service names: every filter and selector attribute is sent', () => {
            const names = [
                'custom_attr',
                'hvac_modes',
                'hvac_mode_list',
                'hvac_mode',
                'fan_mode',
                'fan_mode_list',
                'fan_modes',
            ];
            const attributes = Object.fromEntries(names.map((n) => [n, 'v']));
            comms().onStatesLoaded({
                'x.a': state('x.a', attributes),
            } as any);
            expect(Object.keys(sentAttrs('x.a'))).toEqual(
                expect.arrayContaining(names),
            );
        });

        it('republishes the entities when services change the allowlist', () => {
            ws.getServices.mockReturnValue({} as any);
            ws.getStates.mockReturnValue({
                'x.a': state('x.a', { custom_attr: 'x' }),
            } as any);
            const c = comms();
            c.onStatesLoaded(ws.getStates() as any);
            expect(sentAttrs('x.a')).not.toHaveProperty('custom_attr');

            ws.getServices.mockReturnValue(services);
            c.onServicesUpdated(services);
            const entities = published('entities');
            expect(entities).toHaveLength(2);
            expect(entities[1][1]['x.a'].attributes.custom_attr).toBe('x');
        });

        it('publishes pending state changes with the new allowlist', () => {
            vi.useFakeTimers();
            try {
                ws.getServices.mockReturnValue({} as any);
                ws.getStates.mockReturnValue({} as any);
                const c = comms();
                const change = (id: string) =>
                    c.onStateChanged({
                        entity_id: id,
                        event: {
                            new_state: state(id, { custom_attr: 'x' }),
                        },
                    } as any);
                // the first change publishes at once; the second waits
                change('x.first');
                change('x.a');
                c.onServicesUpdated(services);
                vi.advanceTimersByTime(2000);
                const batch = published('entity').at(-1)![1];
                expect(batch[0].entity_id).toBe('x.a');
                expect(batch[0].attributes.custom_attr).toBe('x');
            } finally {
                vi.useRealTimers();
            }
        });

        it('does not republish the entities when the allowlist is unchanged', () => {
            ws.getStates.mockReturnValue({
                'x.a': state('x.a', { custom_attr: 'x' }),
            } as any);
            const c = comms();
            c.onStatesLoaded(ws.getStates() as any);
            c.onServicesUpdated(services);
            expect(published('entities')).toHaveLength(1);
            expect(published('services')).toHaveLength(1);
        });

        it('keeps a few thousand entities well under 4 MB', () => {
            const states: Record<string, unknown> = {};
            for (let i = 0; i < 4000; i++) {
                states[`media_player.p${i}`] = state(`media_player.p${i}`, {
                    friendly_name: `Player ${i}`,
                    hvac_modes: ['heat', 'cool', 'off'],
                    source_list: Array.from({ length: 300 }, (_, n) => `s${n}`),
                    fan_modes: Array.from({ length: 50 }, (_, n) => `m${n}`),
                    entity_picture: `/api/media_player_proxy/p${i}?token=${'a'.repeat(64)}`,
                    supported_features: 12345,
                });
            }
            comms().onStatesLoaded(states as any);
            const size = JSON.stringify(published('entities')[0][1]).length;
            expect(size).toBeLessThan(3 * 1024 * 1024);
        });

        it('feeds fieldSupported with real light.turn_on filters', () => {
            const filter = {
                attribute: {
                    supported_color_modes: [
                        'brightness',
                        'color_temp',
                        'hs',
                        'xy',
                        'rgb',
                    ],
                },
            };
            comms().onStatesLoaded({
                'light.a': state('light.a', {
                    supported_color_modes: ['color_temp', 'xy'],
                    brightness: 5,
                }),
                'light.b': state('light.b', {
                    supported_color_modes: ['onoff'],
                }),
            } as any);
            const sent = published('entities')[0][1];
            const f = { name: 'brightness_pct', label: 'B', filter };
            expect(fieldSupported(f, ['light.a'], sent)).toBe(true);
            expect(fieldSupported(f, ['light.b'], sent)).toBe(false);
        });

        it('suggests state values for plain, _list and s attribute forms', () => {
            comms().onStatesLoaded({
                'x.plain': state('x.plain', { fan_mode: 'low' }),
                'x.list': state('x.list', { fan_mode_list: ['a', 'b'] }),
                'x.s': state('x.s', { hvac_modes: ['cool'] }),
            } as any);
            const sent = published('entities')[0][1];
            const fan = { attribute: 'fan_mode' };
            expect(stateSuggestions(fan, ['x.plain'], sent)).toEqual(['low']);
            expect(stateSuggestions(fan, ['x.list'], sent)).toEqual(['a', 'b']);
            expect(
                stateSuggestions({ attribute: 'hvac_mode' }, ['x.s'], sent),
            ).toEqual(['cool']);
        });
    });
});

describe('Comms connection', () => {
    const publish = vi.fn();
    let websocket: Websocket;
    let comms: Comms;

    const latest = () =>
        publish.mock.calls.findLast(
            ([topic]) => topic === 'homeassistant/connection/srv',
        );
    const running = () =>
        websocket.onClientConfigUpdate({
            components: [],
            state: 'RUNNING',
        } as any);

    beforeEach(() => {
        publish.mockReset();
        setRED({ comms: { publish } } as any);
        const eventBus = new EventEmitter();
        websocket = new Websocket({} as any, eventBus);
        const ha = new HomeAssistant({
            websocketAPI: websocket,
            httpAPI: mock(),
            eventBus,
        });
        const clientEvents = new ClientEvents({
            node: mock<Node>(),
            emitter: eventBus,
        });
        comms = new Comms('srv', ha, clientEvents);
    });

    const open = (haVersion = '2026.4.1') => {
        websocket.client = { haVersion } as any;
        websocket.onClientOpen();
    };

    it('publishes a retained disconnected state before connecting', () => {
        expect(latest()).toEqual([
            'homeassistant/connection/srv',
            { state: 'disconnected' },
            true,
        ]);
    });

    it('publishes that it is disconnected as the server closes', () => {
        open();
        running();
        websocket.integrationVersion = '5.1.0';

        comms.onClose();

        expect(latest()).toEqual([
            'homeassistant/connection/srv',
            { state: 'disconnected', haVersion: '2026.4.1' },
            true,
        ]);
    });

    it('publishes each state the connection goes through', async () => {
        open();
        expect(latest()?.[1]).toMatchObject({ state: 'starting' });

        await running();
        expect(latest()?.[1]).toMatchObject({ state: 'connected' });

        websocket.resetClient();
        expect(latest()?.[1]).toMatchObject({ state: 'disconnected' });
    });

    it('publishes the Home Assistant and integration versions', () => {
        open();
        expect(latest()?.[1]).toEqual({
            state: 'starting',
            haVersion: '2026.4.1',
        });

        websocket.createIntegrationEvent(INTEGRATION_LOADED, '5.1.0');
        expect(latest()?.[1]).toEqual({
            state: 'starting',
            haVersion: '2026.4.1',
            integrationVersion: '5.1.0',
        });

        websocket.createIntegrationEvent(INTEGRATION_UNLOADED);
        expect(latest()?.[1]).toEqual({
            state: 'starting',
            haVersion: '2026.4.1',
        });
    });

    it('publishes the new Home Assistant version after a reconnect', () => {
        open();
        websocket.resetClient();
        open('2026.5.0');

        expect(latest()?.[1]).toMatchObject({ haVersion: '2026.5.0' });
    });
});
