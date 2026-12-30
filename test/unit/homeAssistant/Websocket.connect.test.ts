import { EventEmitter } from 'events';
import {
    Connection,
    createConnection,
    ERR_CANNOT_CONNECT,
    ERR_CONNECTION_LOST,
    ERR_HASS_HOST_REQUIRED,
    ERR_INVALID_AUTH,
    ERR_INVALID_HTTPS_TO_HTTP,
    getUser,
    HassEvent,
    subscribeConfig,
} from 'home-assistant-js-websocket';
import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HA_EVENT_INTEGRATION } from '../../../src/const';
import { setRED } from '../../../src/globals';
import Websocket, {
    ClientEvent,
    ClientState,
    WebsocketConfig,
} from '../../../src/homeAssistant/Websocket';

vi.mock('home-assistant-js-websocket', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    createConnection: vi.fn(),
    getEntityStatesStore: vi.fn(() => ({ subscribe: vi.fn() })),
    getUser: vi.fn(),
    subscribeConfig: vi.fn(),
    subscribeServices: vi.fn(),
}));

vi.mock('../../../src/homeAssistant/collections', () => ({
    subscribeAreaRegistry: vi.fn(),
    subscribeDeviceRegistry: vi.fn(),
    subscribeEntityRegistry: vi.fn(),
    subscribeFloorRegistry: vi.fn(),
    subscribeLabelRegistry: vi.fn(),
}));

describe('Websocket connecting', function () {
    let eventBus: EventEmitter;
    let websocket: Websocket;
    let close: ReturnType<typeof vi.fn>;
    let subscribeEvents: ReturnType<typeof vi.fn>;

    function connection(haVersion = '2026.12.0') {
        return {
            haVersion,
            addEventListener: vi.fn(),
            close,
            subscribeEvents,
        } as unknown as Connection;
    }

    beforeEach(function () {
        vi.clearAllMocks();
        setRED({ _: (key: string) => key } as unknown as NodeAPI);
        close = vi.fn();
        subscribeEvents = vi.fn().mockResolvedValue(vi.fn());
        vi.mocked(createConnection).mockResolvedValue(connection());
        vi.mocked(getUser).mockResolvedValue({ is_admin: true } as never);
        eventBus = new EventEmitter();
        websocket = new Websocket(
            { host: 'http://localhost:8123' } as WebsocketConfig,
            eventBus,
        );
    });

    it.each([
        {
            code: ERR_CANNOT_CONNECT,
            message: 'home-assistant.error.cannot_connect',
        },
        {
            code: ERR_INVALID_AUTH,
            message: 'home-assistant.error.invalid_auth',
        },
        {
            code: ERR_CONNECTION_LOST,
            message: 'home-assistant.error.connection_lost',
        },
        {
            code: ERR_HASS_HOST_REQUIRED,
            message: 'home-assistant.error.hass_host_required',
        },
        {
            code: ERR_INVALID_HTTPS_TO_HTTP,
            message: 'ERR_INVALID_HTTPS_TO_HTTP',
        },
    ])(
        'rejects with $message when the connection fails',
        async function ({ code, message }) {
            vi.mocked(createConnection).mockRejectedValue(code);
            const onError = vi.fn();
            eventBus.on(ClientEvent.Error, onError);

            await expect(websocket.connect()).rejects.toThrow(message);
            expect(websocket.connectionState).toBe(ClientState.Error);
            expect(onError).toHaveBeenCalledOnce();
        },
    );

    it('rejects with the original error when the failure is unknown', async function () {
        const error = new Error('boom');
        vi.mocked(createConnection).mockRejectedValue(error);

        await expect(websocket.connect()).rejects.toBe(error);
    });

    it('connects to the oldest supported Home Assistant version', async function () {
        vi.mocked(createConnection).mockResolvedValue(connection('2026.4.0'));

        await websocket.connect();

        expect(websocket.connectionState).toBe(ClientState.Connected);
    });

    it('closes the connection to an unsupported Home Assistant version', async function () {
        vi.mocked(createConnection).mockResolvedValue(connection('2026.3.4'));

        await expect(websocket.connect()).rejects.toThrow(
            'home-assistant.error.ha_version_not_supported',
        );
        expect(close).toHaveBeenCalledOnce();
        expect(websocket.connectionState).toBe(ClientState.Error);
    });

    it('closes the connection of a user without admin rights', async function () {
        vi.mocked(getUser).mockResolvedValue({ is_admin: false } as never);

        await expect(websocket.connect()).rejects.toThrow(
            'home-assistant.error.user_not_admin',
        );
        expect(close).toHaveBeenCalledOnce();
        expect(websocket.connectionState).toBe(ClientState.Error);
    });

    it('takes the integration version from integration events', async function () {
        await websocket.connect();
        expect(subscribeEvents).toHaveBeenCalledWith(
            expect.any(Function),
            HA_EVENT_INTEGRATION,
        );
        const onIntegrationEvent = subscribeEvents.mock.calls[0][0] as (
            event: HassEvent,
        ) => void;

        onIntegrationEvent({
            data: { type: 'loaded', version: '5.1.0' },
        } as unknown as HassEvent);

        expect(websocket.integrationVersion).toBe('5.1.0');
    });

    it('follows config updates from Home Assistant', async function () {
        await websocket.connect();
        await vi.waitFor(() => expect(subscribeConfig).toHaveBeenCalled());
        const onConfig = vi.mocked(subscribeConfig).mock.calls[0][1];

        onConfig({ components: [], state: 'RUNNING' } as never);

        await vi.waitFor(() =>
            expect(websocket.isHomeAssistantRunning).toBe(true),
        );
    });
});
