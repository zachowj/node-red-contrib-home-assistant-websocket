import { NodeAPI } from 'node-red';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import issueService from '../../src/common/services/IssueService';
import { NO_VERSION } from '../../src/const';
import { setRED } from '../../src/globals';
import { getEnvironmentData } from '../../src/helpers/diagnostics';
import { getServerConfigNode } from '../../src/helpers/node';
import { getHomeAssistant } from '../../src/homeAssistant';
import { createRoutes } from '../../src/routes';
import { translateKey } from '../helpers/translate';

const bonjour = vi.hoisted(() => ({
    find: vi.fn(),
    stop: vi.fn(),
}));

const routeDebug = vi.hoisted(() => {
    const log = vi.fn();
    const factory = vi.fn((namespace: string) =>
        namespace === 'home-assistant:routes' ? log : vi.fn(),
    );
    return { factory, log };
});

vi.mock('debug', () => ({ default: routeDebug.factory }));
vi.mock('bonjour-service', () => ({
    Bonjour: vi.fn(function () {
        return { find: bonjour.find };
    }),
}));
vi.mock('../../src/helpers/node', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/helpers/node')>()),
    getServerConfigNode: vi.fn(),
}));
vi.mock('../../src/homeAssistant', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../src/homeAssistant')>()),
    getHomeAssistant: vi.fn(),
}));
vi.mock('../../src/helpers/diagnostics', () => ({
    getEnvironmentData: vi.fn(),
}));
vi.mock('../../src/common/services/IssueService', () => ({
    default: { setIssueHidden: vi.fn(), dismissNotice: vi.fn() },
}));

type Handler = (...args: any[]) => any;

describe('editor admin routes', () => {
    const routes = new Map<string, Handler[]>();
    const logError = vi.fn();
    const redNodes: Record<string, unknown> = {};
    const websocket = {
        getDeviceActions: vi.fn(),
        getDeviceActionCapabilities: vi.fn(),
        getDeviceTriggers: vi.fn(),
        getDeviceTriggerCapabilities: vi.fn(),
        getStates: vi.fn(),
        getState: vi.fn(),
        getServices: vi.fn(),
        getEntity: vi.fn(),
        updateTagList: vi.fn(),
        integrationVersion: '1.2.3',
    };
    const homeAssistant = {
        websocket,
        getEntities: vi.fn(),
        getTags: vi.fn(),
        integrationVersion: '1.2.3',
    };

    function createRes() {
        const res = {
            json: vi.fn(),
            send: vi.fn(),
            status: vi.fn(),
            setHeader: vi.fn(),
        };
        res.status.mockReturnValue(res);
        return res;
    }

    // Runs the middleware chain of a route, like Express: stops at the first
    // handler that doesn't call next()
    async function call(
        route: string,
        req: Record<string, unknown> = {},
        { skipPermission = true } = {},
    ) {
        const res = createRes();
        const handlers = routes.get(route)!;
        const request = { params: {}, query: {}, body: {}, ...req };
        for (const handler of handlers.slice(skipPermission ? 1 : 0)) {
            let proceed = false;
            await handler(request, res, () => {
                proceed = true;
            });
            if (!proceed) break;
        }
        return res;
    }

    beforeEach(() => {
        vi.clearAllMocks();
        routes.clear();
        Object.keys(redNodes).forEach((key) => delete redNodes[key]);
        const register =
            (method: string) =>
            (path: string, ...handlers: Handler[]) =>
                routes.set(`${method} ${path}`, handlers);
        setRED({
            auth: {
                needsPermission: vi.fn((permission: string) => permission),
            },
            httpAdmin: { get: register('GET'), post: register('POST') },
            log: { error: logError },
            nodes: { getNode: (id: string) => redNodes[id] },
            _: translateKey,
        } as unknown as NodeAPI);
        vi.mocked(getServerConfigNode).mockReturnValue({} as never);
        vi.mocked(getHomeAssistant).mockReturnValue(homeAssistant as never);
        createRoutes();
    });

    describe('Home Assistant lookup', () => {
        const route = 'GET /homeassistant/services/:serverId?';

        it('answers 503 with a message when there is no server', async () => {
            vi.mocked(getServerConfigNode).mockImplementation(() => {
                throw new Error('Invalid server config');
            });

            const res = await call(route);

            expect(res.status).toHaveBeenCalledWith(503);
            expect(res.send).toHaveBeenCalledWith({
                error: 'No server selected and deployed.',
            });
            expect(res.json).not.toHaveBeenCalled();
        });

        it('answers 503 when the client cannot be created', async () => {
            vi.mocked(getHomeAssistant).mockImplementation(() => {
                throw new Error('no client');
            });

            const res = await call(route);

            expect(res.status).toHaveBeenCalledWith(503);
        });

        it('looks the server up by the serverId param', async () => {
            websocket.getServices.mockReturnValue({});

            await call(route, { params: { serverId: 'abc' } });

            expect(getServerConfigNode).toHaveBeenCalledWith('abc');
        });
    });

    describe('cache headers', () => {
        const route = 'GET /homeassistant/services/:serverId?';

        it('disables caching when the server has cacheJson off', async () => {
            redNodes.abc = { config: { cacheJson: false } };

            const res = await call(route, { params: { id: 'abc' } });

            expect(res.setHeader).toHaveBeenCalledWith(
                'Surrogate-Control',
                'no-store',
            );
            expect(res.setHeader).toHaveBeenCalledWith('Pragma', 'no-cache');
            expect(res.setHeader).toHaveBeenCalledWith('Expires', '0');
            expect(res.setHeader).toHaveBeenCalledWith(
                'Cache-Control',
                'no-store, no-cache, must-revalidate, proxy-revalidate',
            );
        });

        it.each([
            ['cacheJson on', { config: { cacheJson: true } }],
            ['an unknown node', undefined],
        ])('leaves caching alone with %s', async (_name, node) => {
            redNodes.abc = node;

            const res = await call(route, { params: { id: 'abc' } });

            expect(res.setHeader).not.toHaveBeenCalled();
            expect(res.json).toHaveBeenCalled();
        });
    });

    describe.each([
        ['deviceActions', 'getDeviceActions'],
        ['deviceTriggers', 'getDeviceTriggers'],
    ] as const)('%s', (name, method) => {
        const route = `GET /homeassistant/${name}/:serverId?`;

        it('returns the list for the device', async () => {
            websocket[method].mockResolvedValue([{ id: 1 }]);

            const res = await call(route, { query: { deviceId: 'dev1' } });

            expect(websocket[method]).toHaveBeenCalledWith('dev1');
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                data: [{ id: 1 }],
                message: undefined,
            });
        });

        it('reports a failure with its message', async () => {
            websocket[method].mockRejectedValue(new Error('boom'));

            const res = await call(route, { query: { deviceId: 'dev1' } });

            expect(res.json).toHaveBeenCalledWith({
                success: false,
                data: [],
                message: 'boom',
            });
        });
    });

    describe('device actions error logging', () => {
        const route = 'GET /homeassistant/deviceActions/:serverId?';

        it('logs a failed device actions request under the routes namespace', async () => {
            websocket.getDeviceActions.mockRejectedValue(new Error('boom'));

            const res = await call(route, { query: { deviceId: 'dev1' } });

            expect(routeDebug.factory).toHaveBeenCalledWith(
                'home-assistant:routes',
            );
            expect(routeDebug.log).toHaveBeenCalledWith(
                'Error getting device actions. {}',
            );
            expect(res.json).toHaveBeenCalledWith({
                success: false,
                data: [],
                message: 'boom',
            });
        });
    });

    describe.each([
        ['deviceActionCapabilities', 'getDeviceActionCapabilities'],
        ['deviceTriggerCapabilities', 'getDeviceTriggerCapabilities'],
    ] as const)('%s', (name, method) => {
        const route = `GET /homeassistant/${name}/:serverId?`;

        it('parses the event and returns the capabilities', async () => {
            websocket[method].mockResolvedValue([{ name: 'for' }]);

            const res = await call(route, {
                query: { event: JSON.stringify({ domain: 'light' }) },
            });

            expect(websocket[method]).toHaveBeenCalledWith({
                domain: 'light',
            });
            expect(res.json).toHaveBeenCalledWith({
                success: true,
                data: [{ name: 'for' }],
                message: undefined,
            });
        });

        it.each([['not json'], [undefined]])(
            'rejects an invalid event: %s',
            async (event) => {
                const res = await call(route, { query: { event } });

                expect(websocket[method]).not.toHaveBeenCalled();
                expect(res.json).toHaveBeenCalledWith({
                    success: false,
                    data: [],
                    message: 'Invalid event',
                });
            },
        );

        it('reports a failure with its message', async () => {
            websocket[method].mockRejectedValue(new Error('nope'));

            const res = await call(route, { query: { event: '{}' } });

            expect(res.json).toHaveBeenCalledWith({
                success: false,
                data: [],
                message: 'nope',
            });
        });
    });

    describe('entities', () => {
        it('returns the entity ids', async () => {
            homeAssistant.getEntities.mockReturnValue(['light.a']);

            const res = await call('GET /homeassistant/entities/:serverId?');

            expect(res.json).toHaveBeenCalledWith(['light.a']);
        });
    });

    describe('states', () => {
        const route = 'GET /homeassistant/states/:serverId?';

        it('returns every state without an entityId', async () => {
            websocket.getStates.mockReturnValue({ 'light.a': {} });

            const res = await call(route);

            expect(res.json).toHaveBeenCalledWith({ 'light.a': {} });
        });

        it('returns one entity', async () => {
            websocket.getState.mockReturnValue({ state: 'on' });

            const res = await call(route, { query: { entityId: 'light.a' } });

            expect(websocket.getState).toHaveBeenCalledWith('light.a');
            expect(res.json).toHaveBeenCalledWith({ state: 'on' });
        });

        it('returns an empty list for an unknown entity', async () => {
            websocket.getState.mockReturnValue(undefined);

            const res = await call(route, { query: { entityId: 'light.x' } });

            expect(res.json).toHaveBeenCalledWith([]);
        });
    });

    describe('services', () => {
        it('returns the services', async () => {
            websocket.getServices.mockReturnValue({ light: {} });

            const res = await call('GET /homeassistant/services/:serverId?');

            expect(res.json).toHaveBeenCalledWith({ light: {} });
        });
    });

    describe('tags', () => {
        const route = 'GET /homeassistant/tags/:serverId?';

        it('uses the entity name over the tag name when there is one', async () => {
            homeAssistant.getTags.mockReturnValue([
                { id: 't1', name: 'Tag 1', extra: 'dropped' },
                { id: 't2', name: 'Tag 2' },
            ]);
            websocket.getEntity.mockImplementation((id: string) =>
                id === 't1' ? { name: 'Renamed' } : undefined,
            );

            const res = await call(route);

            expect(websocket.updateTagList).not.toHaveBeenCalled();
            expect(res.json).toHaveBeenCalledWith([
                { id: 't1', name: 'Renamed' },
                { id: 't2', name: 'Tag 2' },
            ]);
        });

        it('refreshes the list from Home Assistant when asked to update', async () => {
            websocket.updateTagList.mockResolvedValue([
                { id: 't3', name: 'Fresh' },
            ]);
            websocket.getEntity.mockReturnValue(undefined);

            const res = await call(route, { query: { update: '1' } });

            expect(homeAssistant.getTags).not.toHaveBeenCalled();
            expect(res.json).toHaveBeenCalledWith([
                { id: 't3', name: 'Fresh' },
            ]);
        });
    });

    describe('version', () => {
        const route = 'GET /homeassistant/version/:serverId';

        it('returns the integration version', async () => {
            const res = await call(route);

            expect(res.json).toHaveBeenCalledWith({ version: '1.2.3' });
        });

        it('returns NO_VERSION when the version is unknown', async () => {
            vi.mocked(getHomeAssistant).mockReturnValue({
                integrationVersion: undefined,
            } as never);

            const res = await call(route);

            expect(res.json).toHaveBeenCalledWith({ version: NO_VERSION });
        });
    });

    describe('diagnostics', () => {
        it('sends the environment data', async () => {
            vi.mocked(getEnvironmentData).mockResolvedValue(
                'env report' as never,
            );

            const res = await call('GET /homeassistant/diagnostics');

            expect(res.send).toHaveBeenCalledWith('env report');
        });
    });

    describe('upgrade notices', () => {
        const route = 'POST /homeassistant/issues/notices/dismiss';
        const body = { node: 'node-1', notice: 'conditions' };

        it('dismisses the notice', async () => {
            const res = await call(route, { body });

            expect(issueService.dismissNotice).toHaveBeenCalledWith(
                'node-1',
                'conditions',
            );
            expect(res.json).toHaveBeenCalledWith({});
        });

        it('logs and answers 500 when saving fails', async () => {
            const error = new Error('disk full');
            vi.mocked(issueService.dismissNotice).mockRejectedValue(error);

            const res = await call(route, { body });

            expect(logError).toHaveBeenCalledWith(error);
            expect(res.status).toHaveBeenCalledWith(500);
        });
    });

    describe('hidden issues', () => {
        const route = 'POST /homeassistant/issues/hidden';

        const body = { node: 'node-1', type: 'entityId', hidden: true };

        it.each([true, false])(
            'sets the hidden state (%s) and answers with an empty object',
            async (hidden) => {
                const res = await call(route, { body: { ...body, hidden } });

                expect(issueService.setIssueHidden).toHaveBeenCalledWith(
                    'node-1',
                    'entityId',
                    hidden,
                );
                expect(res.json).toHaveBeenCalledWith({});
            },
        );

        it.each([
            ['no node', { ...body, node: undefined }],
            ['no type', { ...body, type: undefined }],
            ['an unknown type', { ...body, type: 'nope' }],
            ['no state', { ...body, hidden: undefined }],
            ['a state that is not a boolean', { ...body, hidden: 'false' }],
            ['the old body', { issue: 'node-1' }],
        ])('answers 400 for %s', async (_, body) => {
            const res = await call(route, { body });

            expect(res.status).toHaveBeenCalledWith(400);
            expect(res.json).toHaveBeenCalledWith({
                error: 'Invalid hidden issue',
            });
            expect(issueService.setIssueHidden).not.toHaveBeenCalled();
        });

        it('logs and answers 500 when saving fails', async () => {
            const error = new Error('disk full');
            vi.mocked(issueService.setIssueHidden).mockRejectedValue(error);

            const res = await call(route, { body });

            expect(logError).toHaveBeenCalledWith(error);
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json).toHaveBeenCalledWith({
                error: 'Unable to save hidden issue',
            });
        });
    });

    describe('discover', () => {
        const route = 'GET /homeassistant/discover';

        beforeEach(() => {
            vi.useFakeTimers();
            bonjour.find.mockReturnValue({ stop: bonjour.stop });
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('answers with the found servers after a delay, then stops browsing', async () => {
            const res = createRes();
            routes.get(route)![1]({}, res);
            const onUp = bonjour.find.mock.calls[0][1];
            onUp({ name: 'Home', txt: { base_url: 'http://ha.local:8123' } });
            onUp({ txt: { base_url: 'http://other:8123' } });

            expect(bonjour.find).toHaveBeenCalledWith(
                { type: 'home-assistant' },
                expect.any(Function),
            );
            expect(res.json).not.toHaveBeenCalled();

            vi.advanceTimersByTime(3000);

            expect(res.json).toHaveBeenCalledWith([
                {
                    label: 'Home (http://ha.local:8123)',
                    value: 'http://ha.local:8123',
                },
                { label: 'http://other:8123', value: 'http://other:8123' },
            ]);
            expect(bonjour.stop).toHaveBeenCalledOnce();
        });
    });
});
