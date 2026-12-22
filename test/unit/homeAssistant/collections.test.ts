import { Connection, HassEvent } from 'home-assistant-js-websocket';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
    subscribeAreaRegistry,
    subscribeDeviceRegistry,
    subscribeEntityRegistry,
    subscribeFloorRegistry,
    subscribeLabelRegistry,
} from '../../../src/homeAssistant/collections';

describe('Home Assistant registry collections', function () {
    const connectionLost = {
        type: 'result',
        success: false,
        error: { code: 3, message: 'Connection lost' },
    };

    function setup() {
        let updateHandler: ((event: HassEvent) => void) | undefined;
        const sendMessagePromise = vi
            .fn()
            .mockResolvedValueOnce([])
            .mockRejectedValueOnce(connectionLost);
        const mockConnection = {
            connected: true,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            sendMessagePromise,
            subscribeEvents: vi.fn((handler: (event: HassEvent) => void) => {
                updateHandler = handler;
                return Promise.resolve(vi.fn());
            }),
        };
        const connection = mockConnection as unknown as Connection;

        subscribeEntityRegistry(connection, vi.fn());

        return {
            connection: mockConnection,
            runUpdate: () => {
                if (!updateHandler) {
                    throw new Error(
                        'Registry update handler was not registered',
                    );
                }

                return (updateHandler as unknown as () => Promise<void>)();
            },
            sendMessagePromise,
        };
    }

    beforeEach(function () {
        vi.useRealTimers();
    });

    it('handles a registry fetch rejected after disconnect', async function () {
        const { connection, runUpdate, sendMessagePromise } = setup();
        connection.connected = false;

        await expect(runUpdate()).resolves.toBeUndefined();
        expect(sendMessagePromise).toHaveBeenCalledTimes(2);
    });

    it('preserves fetch errors while the connection is still live', async function () {
        const { runUpdate } = setup();

        await expect(runUpdate()).rejects.toEqual(connectionLost);
    });

    describe.each([
        ['area', subscribeAreaRegistry, 'config/area_registry/list'],
        ['device', subscribeDeviceRegistry, 'config/device_registry/list'],
        ['entity', subscribeEntityRegistry, 'config/entity_registry/list'],
        ['floor', subscribeFloorRegistry, 'config/floor_registry/list'],
        ['label', subscribeLabelRegistry, 'config/label_registry/list'],
    ] as const)('%s registry', function (name, subscribe, listType) {
        function setupRegistry() {
            const handlers: Record<string, () => Promise<void>> = {};
            const first = [{ id: 'first' }];
            const second = [{ id: 'second' }];
            const sendMessagePromise = vi
                .fn()
                .mockResolvedValueOnce(first)
                .mockResolvedValueOnce(second);
            const connection = {
                connected: true,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
                sendMessagePromise,
                subscribeEvents: vi.fn(
                    (handler: () => Promise<void>, eventType: string) => {
                        handlers[eventType] = handler;
                        return Promise.resolve(vi.fn());
                    },
                ),
            };
            const cb = vi.fn();

            (subscribe as (c: Connection, cb: (s: never) => void) => void)(
                connection as unknown as Connection,
                cb,
            );

            return {
                connection,
                cb,
                handlers,
                sendMessagePromise,
                first,
                second,
            };
        }

        it('fetches the registry and passes it to the callback', async function () {
            const { cb, sendMessagePromise, first } = setupRegistry();

            await vi.waitFor(() => expect(cb).toHaveBeenCalledWith(first));
            expect(sendMessagePromise).toHaveBeenCalledWith({ type: listType });
        });

        it(`refetches when ${name}_registry_updated fires`, async function () {
            const { cb, connection, handlers, second } = setupRegistry();
            await vi.waitFor(() => expect(cb).toHaveBeenCalledTimes(1));
            expect(connection.subscribeEvents).toHaveBeenCalledWith(
                expect.any(Function),
                `${name}_registry_updated`,
            );

            await handlers[`${name}_registry_updated`]();

            await vi.waitFor(() => expect(cb).toHaveBeenLastCalledWith(second));
            expect(cb).toHaveBeenCalledTimes(2);
        });
    });
});
