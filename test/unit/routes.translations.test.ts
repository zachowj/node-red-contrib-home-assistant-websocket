import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, MockProxy } from 'vitest-mock-extended';

import { setRED } from '../../src/globals';
import HomeAssistant from '../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../src/homeAssistant/Http';
import WebsocketAPI, {
    ClientEvent,
    ClientState,
} from '../../src/homeAssistant/Websocket';
import { createRoutes } from '../../src/routes';

type Resources = Record<string, string>;

describe('translations route', () => {
    const routes = new Map<string, (...args: any[]) => any>();
    let websocket: MockProxy<WebsocketAPI>;
    let eventBus: EventEmitter;
    let homeAssistant: HomeAssistant;

    const callRoute = async (query: Record<string, string>) => {
        const res = { json: vi.fn(), status: vi.fn() };
        await routes.get('GET /homeassistant/translations/:serverId?')!(
            { query, params: {}, homeAssistant },
            res,
        );
        expect(res.status).not.toHaveBeenCalled();
        return res.json.mock.calls[0][0] as Resources;
    };

    const sentMessages = () =>
        websocket.send.mock.calls.map(([message]) => message);

    beforeEach(() => {
        routes.clear();
        setRED({
            auth: { needsPermission: vi.fn(() => () => undefined) },
            httpAdmin: {
                get: (path: string, ...handlers: ((...args: any[]) => any)[]) =>
                    routes.set(`GET ${path}`, handlers.at(-1)!),
                post: vi.fn(),
            },
            log: { error: vi.fn() },
        } as unknown as NodeAPI);
        createRoutes();

        websocket = mock<WebsocketAPI>();
        websocket.connectionState = ClientState.Connected;
        websocket.send.mockResolvedValue({ resources: {} });
        eventBus = new EventEmitter();
        homeAssistant = new HomeAssistant({
            websocketAPI: websocket,
            httpAPI: mock<HttpAPI>(),
            eventBus,
        });
    });

    describe('language sent to Home Assistant', () => {
        it.each([
            ['en-US', 'en'],
            ['zh-TW', 'zh-Hant'],
            ['zh-CN', 'zh-Hans'],
            ['pt-BR', 'pt-BR'],
            ['de-DE', 'de'],
            ['not a locale!', 'en'],
        ])('maps %s to %s', async (lang, expected) => {
            await callRoute({ cat: 'device_automation', lang });

            expect(sentMessages()).toEqual([
                {
                    type: 'frontend/get_translations',
                    category: 'device_automation',
                    language: expected,
                },
            ]);
        });

        it('uses en when no locale is given', async () => {
            await callRoute({ cat: 'device_automation' });

            expect(sentMessages()[0]).toMatchObject({ language: 'en' });
        });
    });

    describe('integration filter', () => {
        it('sends a single integration', async () => {
            await callRoute({ cat: 'device_automation', integration: 'hue' });

            expect(sentMessages()[0]).toMatchObject({ integration: ['hue'] });
        });

        it('sends a comma-separated list, ignoring blanks', async () => {
            await callRoute({
                cat: 'device_automation',
                integration: 'hue, ,zha,,',
            });

            expect(sentMessages()[0]).toMatchObject({
                integration: ['hue', 'zha'],
            });
        });

        it('sends no integration filter when none is given', async () => {
            await callRoute({ cat: 'device_automation' });

            expect(sentMessages()[0]).not.toHaveProperty('integration');
        });

        it('returns only the translations of the requested integrations', async () => {
            websocket.send.mockResolvedValue({
                resources: {
                    'component.hue.device_automation.trigger_type.press':
                        'Pressed',
                    'component.zha.device_automation.trigger_type.press':
                        'Press',
                },
            });

            const result = await callRoute({
                cat: 'device_automation',
                integration: 'hue,zha',
            });

            expect(result).toEqual({
                'component.hue.device_automation.trigger_type.press': 'Pressed',
                'component.zha.device_automation.trigger_type.press': 'Press',
            });
        });
    });

    it('returns {} without asking Home Assistant when cat is missing', async () => {
        const result = await callRoute({ lang: 'en' });

        expect(result).toEqual({});
        expect(websocket.send).not.toHaveBeenCalled();
    });

    describe('caching', () => {
        const hue = { 'component.hue.device_automation.trigger_type.a': 'A' };
        const zha = { 'component.zha.device_automation.trigger_type.b': 'B' };

        it('answers a repeat request without asking Home Assistant again', async () => {
            websocket.send.mockResolvedValue({ resources: hue });
            const query = { cat: 'device_automation', integration: 'hue' };

            await callRoute(query);
            const result = await callRoute(query);

            expect(result).toEqual(hue);
            expect(websocket.send).toHaveBeenCalledTimes(1);
        });

        it('answers a repeat all-integrations request from the cache', async () => {
            websocket.send.mockResolvedValue({ resources: { ...hue, ...zha } });

            await callRoute({ cat: 'device_automation' });
            const result = await callRoute({ cat: 'device_automation' });

            expect(result).toEqual({ ...hue, ...zha });
            expect(websocket.send).toHaveBeenCalledTimes(1);
        });

        it('keeps languages and categories apart', async () => {
            await callRoute({ cat: 'device_automation', integration: 'hue' });
            await callRoute({
                cat: 'device_automation',
                integration: 'hue',
                lang: 'de',
            });
            await callRoute({ cat: 'entity', integration: 'hue' });

            expect(websocket.send).toHaveBeenCalledTimes(3);
        });

        it('fetches only the missing integrations of a superset, in one call', async () => {
            websocket.send.mockResolvedValueOnce({ resources: hue });
            await callRoute({ cat: 'device_automation', integration: 'hue' });

            websocket.send.mockResolvedValueOnce({ resources: zha });
            const result = await callRoute({
                cat: 'device_automation',
                integration: 'hue,zha,mqtt',
            });

            expect(result).toEqual({ ...hue, ...zha });
            expect(sentMessages()).toHaveLength(2);
            expect(sentMessages()[1]).toMatchObject({
                integration: ['zha', 'mqtt'],
            });
        });

        it('does not fetch integrations again that had no translations', async () => {
            websocket.send.mockResolvedValue({ resources: {} });
            const query = { cat: 'device_automation', integration: 'mqtt' };

            await callRoute(query);
            const result = await callRoute(query);

            expect(result).toEqual({});
            expect(websocket.send).toHaveBeenCalledTimes(1);
        });
    });

    describe('clearing', () => {
        const query = { cat: 'device_automation', integration: 'hue' };

        const componentLoaded = () => {
            const subscription = websocket.subscribeMessage.mock.calls.find(
                ([, message]) =>
                    message.type === 'subscribe_events' &&
                    message.event_type === 'component_loaded',
            );
            expect(subscription).toBeDefined();
            subscription![0]({
                event_type: 'component_loaded',
                data: { component: 'hue' },
            });
        };

        it.each([ClientEvent.Open, ClientEvent.Close])(
            'fetches again after the client emits %s',
            async (event) => {
                await callRoute(query);
                eventBus.emit(event);
                await callRoute(query);

                expect(websocket.send).toHaveBeenCalledTimes(2);
            },
        );

        it('fetches again after Home Assistant loads a component', async () => {
            eventBus.emit(ClientEvent.Connected);
            await callRoute(query);
            componentLoaded();
            await callRoute(query);

            expect(websocket.send).toHaveBeenCalledTimes(2);
        });

        it('subscribes to component_loaded only once', () => {
            eventBus.emit(ClientEvent.Connected);
            eventBus.emit(ClientEvent.Connected);

            expect(websocket.subscribeMessage).toHaveBeenCalledTimes(1);
        });
    });

    describe('quiet failure', () => {
        const query = { cat: 'device_automation', integration: 'hue' };
        const hue = { 'component.hue.device_automation.trigger_type.a': 'A' };

        it('returns {} without asking Home Assistant when disconnected', async () => {
            websocket.connectionState = ClientState.Disconnected;

            const result = await callRoute(query);

            expect(result).toEqual({});
            expect(websocket.send).not.toHaveBeenCalled();
        });

        it('caches nothing while disconnected', async () => {
            websocket.connectionState = ClientState.Disconnected;
            await callRoute(query);
            websocket.connectionState = ClientState.Connected;
            websocket.send.mockResolvedValue({ resources: hue });

            const result = await callRoute(query);

            expect(result).toEqual(hue);
        });

        it('returns {} and caches nothing when the send fails', async () => {
            websocket.send.mockRejectedValueOnce(new Error('timeout'));
            const failed = await callRoute(query);
            websocket.send.mockResolvedValue({ resources: hue });
            const retried = await callRoute(query);

            expect(failed).toEqual({});
            expect(retried).toEqual(hue);
        });

        it('returns {} and caches nothing when send throws synchronously', async () => {
            websocket.send.mockImplementationOnce(() => {
                throw new Error('Client is not connected');
            });
            const failed = await callRoute(query);
            const retried = await callRoute(query);

            expect(failed).toEqual({});
            expect(websocket.send).toHaveBeenCalledTimes(2);
            expect(retried).toEqual({});
        });

        it.each([
            ['integration', query],
            ['all-integrations', { cat: 'device_automation' }],
        ])(
            'caches nothing from a %s fetch when the connection drops during it',
            async (_, request) => {
                let resolveSend!: (value: unknown) => void;
                websocket.send.mockReturnValueOnce(
                    new Promise((resolve) => (resolveSend = resolve)),
                );
                const pending = callRoute(request);
                websocket.connectionState = ClientState.Disconnected;
                eventBus.emit(ClientEvent.Close);
                websocket.connectionState = ClientState.Connected;
                eventBus.emit(ClientEvent.Open);
                resolveSend({ resources: hue });
                await pending;

                websocket.send.mockResolvedValue({ resources: hue });
                await callRoute(request);

                expect(websocket.send).toHaveBeenCalledTimes(2);
            },
        );
    });
});
