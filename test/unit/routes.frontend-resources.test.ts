import {
    mdiHelpCircleOutline,
    mdiLightbulb,
    mdiLightbulbOutline,
    mdiSofa,
} from '@mdi/js';
import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, MockProxy } from 'vitest-mock-extended';

import { setRED } from '../../src/globals';
import HomeAssistant from '../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../src/homeAssistant/Http';
import WebsocketAPI, { ClientEvent } from '../../src/homeAssistant/Websocket';
import { createRoutes } from '../../src/routes';
import { fakeWebsocket } from '../helpers/fakeWebsocket';

type Message = { type: string; [key: string]: unknown };

describe('frontend resource routes', () => {
    const routes = new Map<string, (...args: any[]) => any>();
    let websocket: MockProxy<WebsocketAPI>;
    let eventBus: EventEmitter;
    let homeAssistant: HomeAssistant;
    let connected: boolean;
    let componentLoaded: (() => void) | undefined;
    let respond: (message: Message) => unknown;

    const callRoute = async (name: string, query: Record<string, string>) => {
        const res = { json: vi.fn() };
        await routes.get(`GET /homeassistant/${name}/:serverId?`)!(
            { query, homeAssistant },
            res,
        );
        expect(res.json).toHaveBeenCalledOnce();
        return res.json.mock.calls[0][0];
    };

    const sent = () =>
        websocket.send.mock.calls.map(([message]) => message as Message);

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

        connected = true;
        componentLoaded = undefined;
        respond = () => ({ resources: {} });
        websocket = fakeWebsocket();
        Object.defineProperty(websocket, 'isConnected', {
            get: () => connected,
        });
        websocket.client = {
            subscribeEvents: vi.fn(async (callback: () => void) => {
                componentLoaded = callback;
            }),
        } as unknown as WebsocketAPI['client'];
        websocket.send.mockImplementation(async (message) =>
            respond(message as Message),
        );
        eventBus = new EventEmitter();
        homeAssistant = new HomeAssistant({
            websocketAPI: websocket,
            httpAPI: mock<HttpAPI>(),
            eventBus,
        });
    });

    describe.each([
        [
            'configEntries',
            { type: 'config_entries/get' },
            [
                {
                    entry_id: 'e1',
                    domain: 'hue',
                    title: 'Attic',
                    state: 'loaded',
                    reason: 'x',
                },
            ],
            [{ id: 'e1', domain: 'hue', name: 'Attic' }],
        ],
        [
            'themes',
            { type: 'frontend/get_themes' },
            { themes: { Nord: { 'primary-color': '#fff' } } },
            [{ id: 'Nord', name: 'Nord' }],
        ],
        [
            'conversationAgents',
            { type: 'conversation/agent/list' },
            { agents: [{ id: 'a1', name: 'A', supported_languages: [] }] },
            [{ id: 'a1', name: 'A' }],
        ],
        [
            'apps',
            { type: 'supervisor/api', endpoint: '/addons', method: 'get' },
            { addons: [{ slug: 'ssh', name: 'SSH', version: '1' }] },
            [{ id: 'ssh', name: 'SSH' }],
        ],
    ])('%s', (name, command, response, choices) => {
        it('sends one command and returns only what the editor uses', async () => {
            respond = () => response;
            expect(await callRoute(name, {})).toEqual({ choices });
            expect(sent()).toEqual([command]);
        });

        it('returns {} when disconnected or the command fails', async () => {
            connected = false;
            expect(await callRoute(name, {})).toEqual({});
            expect(websocket.send).not.toHaveBeenCalled();
            connected = true;
            websocket.send.mockRejectedValueOnce(new Error('unknown'));
            expect(await callRoute(name, {})).toEqual({});
        });
    });

    describe('translations', () => {
        const resources = {
            'component.light.device_automation.action_type.turn_on':
                'Turn on {entity_name}',
            'component.switch.device_automation.action_type.turn_on':
                'Turn on {entity_name}',
        };

        beforeEach(() => {
            respond = (message) => {
                const integrations = message.integration as
                    string[] | undefined;
                return {
                    resources: Object.fromEntries(
                        Object.entries(resources).filter(
                            ([key]) =>
                                !integrations ||
                                integrations.includes(key.split('.')[1]),
                        ),
                    ),
                };
            };
        });

        it('returns the flat translation map from Home Assistant', async () => {
            const result = await callRoute('translations', {
                cat: 'device_automation',
                lang: 'en',
            });

            expect(result).toEqual(resources);
            expect(sent()).toEqual([
                {
                    type: 'frontend/get_translations',
                    category: 'device_automation',
                    language: 'en',
                },
            ]);
        });

        it.each([
            ['en-US', 'en'],
            ['zh-TW', 'zh-Hant'],
            ['zh-CN', 'zh-Hans'],
            ['pt-BR', 'pt-BR'],
            ['de-DE', 'de'],
            ['fr', 'fr'],
            [undefined, 'en'],
            ['not a locale!', 'en'],
        ])('maps the locale %s to %s', async (lang, language) => {
            await callRoute('translations', {
                cat: 'device_automation',
                ...(lang !== undefined && { lang }),
            });

            expect(sent()[0].language).toBe(language);
        });

        it.each([
            ['light', ['light']],
            ['light,switch', ['light', 'switch']],
            [' light , ,switch,', ['light', 'switch']],
        ])(
            'sends the integration filter %j as %j',
            async (integration, expected) => {
                await callRoute('translations', {
                    cat: 'device_automation',
                    integration,
                });

                expect(sent()[0].integration).toEqual(expected);
            },
        );

        it('sends no integration filter when none is given', async () => {
            await callRoute('translations', {
                cat: 'device_automation',
                integration: '',
            });

            expect(sent()[0]).not.toHaveProperty('integration');
        });

        it('returns only the requested integrations', async () => {
            const result = await callRoute('translations', {
                cat: 'device_automation',
                integration: 'light',
            });

            expect(result).toEqual({
                'component.light.device_automation.action_type.turn_on':
                    'Turn on {entity_name}',
            });
        });

        it('answers a repeat request without asking Home Assistant again', async () => {
            const query = { cat: 'device_automation', integration: 'light' };
            const first = await callRoute('translations', query);
            const second = await callRoute('translations', query);

            expect(second).toEqual(first);
            expect(websocket.send).toHaveBeenCalledOnce();
        });

        it('fetches only the missing integrations of a larger request, in one call', async () => {
            await callRoute('translations', {
                cat: 'device_automation',
                integration: 'light',
            });
            const result = await callRoute('translations', {
                cat: 'device_automation',
                integration: 'light,switch,zwave',
            });

            expect(result).toEqual(resources);
            expect(sent()).toHaveLength(2);
            expect(sent()[1].integration).toEqual(['switch', 'zwave']);
        });

        it('remembers each integration of a combined request separately', async () => {
            await callRoute('translations', {
                cat: 'device_automation',
                integration: 'light,switch',
            });
            const result = await callRoute('translations', {
                cat: 'device_automation',
                integration: 'switch',
            });

            expect(result).toEqual({
                'component.switch.device_automation.action_type.turn_on':
                    'Turn on {entity_name}',
            });
            expect(websocket.send).toHaveBeenCalledOnce();
        });

        it('does not ask again for integrations Home Assistant has nothing for', async () => {
            const query = { cat: 'device_automation', integration: 'zwave' };
            expect(await callRoute('translations', query)).toEqual({});
            expect(await callRoute('translations', query)).toEqual({});

            expect(websocket.send).toHaveBeenCalledOnce();
        });

        it('caches each language separately', async () => {
            await callRoute('translations', {
                cat: 'device_automation',
                lang: 'en',
            });
            await callRoute('translations', {
                cat: 'device_automation',
                lang: 'de',
            });

            expect(sent().map((message) => message.language)).toEqual([
                'en',
                'de',
            ]);
        });

        it.each([ClientEvent.Open, ClientEvent.Close])(
            'asks again after the client event %s',
            async (event) => {
                const query = { cat: 'device_automation' };
                await callRoute('translations', query);
                eventBus.emit(event);
                await callRoute('translations', query);

                expect(websocket.send).toHaveBeenCalledTimes(2);
            },
        );

        it('asks again after Home Assistant loads an integration', async () => {
            eventBus.emit(ClientEvent.Connected);
            await vi.waitFor(() => expect(componentLoaded).toBeDefined());
            expect(websocket.client.subscribeEvents).toHaveBeenCalledWith(
                expect.any(Function),
                'component_loaded',
            );

            const query = { cat: 'device_automation' };
            await callRoute('translations', query);
            componentLoaded!();
            await callRoute('translations', query);

            expect(websocket.send).toHaveBeenCalledTimes(2);
        });

        it('subscribes to component_loaded only once', async () => {
            eventBus.emit(ClientEvent.Connected);
            eventBus.emit(ClientEvent.Connected);
            await vi.waitFor(() => expect(componentLoaded).toBeDefined());

            expect(websocket.client.subscribeEvents).toHaveBeenCalledOnce();
        });

        it('subscribes to component_loaded again after a reconnect when it failed', async () => {
            vi.mocked(websocket.client.subscribeEvents).mockRejectedValueOnce(
                new Error('connection lost'),
            );
            eventBus.emit(ClientEvent.Connected);
            await vi.waitFor(() =>
                expect(websocket.client.subscribeEvents).toHaveBeenCalledOnce(),
            );
            expect(componentLoaded).toBeUndefined();

            eventBus.emit(ClientEvent.Open);
            await vi.waitFor(() => expect(componentLoaded).toBeDefined());
        });

        it('returns {} without asking Home Assistant while disconnected', async () => {
            connected = false;
            const query = { cat: 'device_automation' };

            expect(await callRoute('translations', query)).toEqual({});
            expect(websocket.send).not.toHaveBeenCalled();

            connected = true;
            expect(await callRoute('translations', query)).toEqual(resources);
        });

        it('returns {} and caches nothing when the command fails', async () => {
            websocket.send.mockRejectedValueOnce(new Error('unknown category'));
            const query = { cat: 'device_automation' };

            expect(await callRoute('translations', query)).toEqual({});
            expect(await callRoute('translations', query)).toEqual(resources);
            expect(websocket.send).toHaveBeenCalledTimes(2);
        });

        it('caches nothing when the connection resets during a fetch', async () => {
            const fetchResponse = respond;
            respond = (message) => {
                // Reconnects before Home Assistant answers
                eventBus.emit(ClientEvent.Close);
                eventBus.emit(ClientEvent.Open);
                return fetchResponse(message);
            };
            const query = { cat: 'device_automation' };
            await callRoute('translations', query);
            respond = fetchResponse;
            await callRoute('translations', query);

            expect(websocket.send).toHaveBeenCalledTimes(2);
        });

        it('caches nothing when the connection is lost during a fetch', async () => {
            const fetchResponse = respond;
            respond = (message) => {
                connected = false;
                eventBus.emit(ClientEvent.Close);
                return fetchResponse(message);
            };
            const query = { cat: 'device_automation' };
            await callRoute('translations', query);
            connected = true;
            respond = fetchResponse;
            await callRoute('translations', query);

            expect(websocket.send).toHaveBeenCalledTimes(2);
        });

        it('returns {} when the category is missing', async () => {
            expect(await callRoute('translations', { lang: 'en' })).toEqual({});
            expect(websocket.send).not.toHaveBeenCalled();
        });
    });

    describe('icons', () => {
        it('replaces every nested mdi: name with its SVG path', async () => {
            respond = () => ({
                resources: {
                    light: {
                        _: {
                            default: 'mdi:lightbulb',
                            state: { off: 'mdi:lightbulb-outline' },
                        },
                    },
                },
            });

            const result = await callRoute('icons', {
                cat: 'entity_component',
                integration: 'light',
            });

            expect(result).toEqual({
                light: {
                    _: {
                        default: mdiLightbulb,
                        state: { off: mdiLightbulbOutline },
                    },
                },
            });
            expect(sent()).toEqual([
                {
                    type: 'frontend/get_icons',
                    category: 'entity_component',
                    integration: ['light'],
                },
            ]);
        });

        it('uses the fallback icon for unknown names and leaves other strings alone', async () => {
            respond = () => ({
                resources: {
                    light: {
                        _: { default: 'mdi:not-a-real-icon' },
                        other: 'hass:lightbulb',
                    },
                },
            });

            const result = await callRoute('icons', {
                cat: 'entity_component',
            });

            expect(result).toEqual({
                light: {
                    _: { default: mdiHelpCircleOutline },
                    other: 'hass:lightbulb',
                },
            });
        });

        it('fetches only missing integrations and remembers empty ones', async () => {
            respond = (message) => {
                const integrations = message.integration as string[];
                return {
                    resources: integrations.includes('light')
                        ? { light: { _: { default: 'mdi:lightbulb' } } }
                        : {},
                };
            };

            await callRoute('icons', {
                cat: 'entity_component',
                integration: 'zwave',
            });
            const result = await callRoute('icons', {
                cat: 'entity_component',
                integration: 'light,zwave',
            });
            await callRoute('icons', {
                cat: 'entity_component',
                integration: 'zwave,light',
            });

            expect(result).toEqual({ light: { _: { default: mdiLightbulb } } });
            expect(sent().map((message) => message.integration)).toEqual([
                ['zwave'],
                ['light'],
            ]);
        });

        it('returns {} while disconnected', async () => {
            connected = false;

            expect(
                await callRoute('icons', { cat: 'entity_component' }),
            ).toEqual({});
            expect(websocket.send).not.toHaveBeenCalled();
        });

        it.each([ClientEvent.Open, ClientEvent.Close])(
            'asks again after the client event %s',
            async (event) => {
                const query = { cat: 'entity_component' };
                await callRoute('icons', query);
                eventBus.emit(event);
                await callRoute('icons', query);

                expect(websocket.send).toHaveBeenCalledTimes(2);
            },
        );

        it('asks again after Home Assistant loads an integration', async () => {
            eventBus.emit(ClientEvent.Connected);
            await vi.waitFor(() => expect(componentLoaded).toBeDefined());

            const query = { cat: 'entity_component' };
            await callRoute('icons', query);
            componentLoaded!();
            await callRoute('icons', query);

            expect(websocket.send).toHaveBeenCalledTimes(2);
        });

        it('returns {} and caches nothing when the command fails', async () => {
            respond = () => ({
                resources: { light: { _: { default: 'mdi:lightbulb' } } },
            });
            websocket.send.mockRejectedValueOnce(new Error('bad category'));
            const query = { cat: 'entity_component' };

            expect(await callRoute('icons', query)).toEqual({});
            expect(await callRoute('icons', query)).toEqual({
                light: { _: { default: mdiLightbulb } },
            });
            expect(websocket.send).toHaveBeenCalledTimes(2);
        });

        it('returns {} when the category is missing', async () => {
            expect(await callRoute('icons', {})).toEqual({});
            expect(websocket.send).not.toHaveBeenCalled();
        });
    });

    describe('mdi', () => {
        it('returns the paths of mdi: names without asking Home Assistant', async () => {
            expect(
                await callRoute('mdi', {
                    names: 'mdi:sofa, mdi:no-such-icon,hass:x',
                }),
            ).toEqual({
                'mdi:sofa': mdiSofa,
                'mdi:no-such-icon': mdiHelpCircleOutline,
            });
            expect(websocket.send).not.toHaveBeenCalled();
        });

        it('returns {} without names', async () => {
            expect(await callRoute('mdi', {})).toEqual({});
        });
    });

    describe('manifest', () => {
        const docs = 'https://www.home-assistant.io/integrations/light';

        beforeEach(() => {
            respond = () => ({ documentation: docs, domain: 'light' });
        });

        it('returns the documentation url of one integration', async () => {
            expect(
                await callRoute('manifest', { integration: 'light' }),
            ).toEqual({ url: docs });
            expect(sent()).toEqual([
                { type: 'manifest/get', integration: 'light' },
            ]);
        });

        it('asks once per integration until the cache is cleared', async () => {
            await callRoute('manifest', { integration: 'light' });
            await callRoute('manifest', { integration: 'light' });
            expect(websocket.send).toHaveBeenCalledTimes(1);

            eventBus.emit(ClientEvent.Connected);
            await vi.waitFor(() => expect(componentLoaded).toBeDefined());
            componentLoaded!();
            await callRoute('manifest', { integration: 'light' });
            expect(websocket.send).toHaveBeenCalledTimes(2);
        });

        it.each(['javascript:alert(1)', 'not a url', '', undefined, 42])(
            'returns {} for the documentation %s',
            async (documentation) => {
                respond = () => ({ documentation });
                expect(
                    await callRoute('manifest', { integration: 'light' }),
                ).toEqual({});
            },
        );

        it('returns {} without an integration', async () => {
            expect(await callRoute('manifest', {})).toEqual({});
            expect(websocket.send).not.toHaveBeenCalled();
        });

        it('returns {} and caches nothing while disconnected', async () => {
            connected = false;
            expect(
                await callRoute('manifest', { integration: 'light' }),
            ).toEqual({});
            expect(websocket.send).not.toHaveBeenCalled();
        });

        it('returns {} when the command fails', async () => {
            respond = () => {
                throw new Error('unknown integration');
            };
            expect(
                await callRoute('manifest', { integration: 'light' }),
            ).toEqual({});
        });
    });
});
