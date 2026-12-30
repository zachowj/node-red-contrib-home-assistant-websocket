import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import InputError from '../../../../src/common/errors/InputError';
import { HaEventMessage } from '../../../../src/common/integration/BidirectionalEntityIntegration';
import { DiscoveryMessage } from '../../../../src/common/integration/EntityIntegration';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import { IntegrationEvent } from '../../../../src/common/integration/Integration';
import { LastPayloadData } from '../../../../src/common/services/StorageService/types';
import State from '../../../../src/common/State';
import { NO_VERSION } from '../../../../src/const';
import { HaEvent } from '../../../../src/homeAssistant';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';

setupControllerTestHarnessGlobals();

const VERSIONED = '5.1.0';

function createIntegration(
    integrationVersion = VERSIONED,
    lastPayload?: LastPayloadData,
) {
    let stored = lastPayload;
    const state = mock<State>();
    state.getLastPayload.mockImplementation(() => stored);
    state.setLastPayload.mockImplementation(async (payload) => {
        stored = payload;
    });
    const entityConfigNode = mock<EntityConfigNode>();
    entityConfigNode.id = 'entity_config_node';
    entityConfigNode.config = {
        server: 'server_1',
    } as EntityConfigNode['config'];
    const websocket = mock<WebsocketAPI>();
    websocket.integrationFeatures = [];
    websocket.integrationVersion = integrationVersion;
    websocket.waitForIntegration.mockImplementation(
        async () => websocket.integrationVersion !== NO_VERSION,
    );
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus: new EventEmitter(),
    });

    const integration = new InputEntityIntegration({
        clientEvents: mock(),
        homeAssistant,
        state,
        entityConfigNode,
    });

    return {
        entityConfigNode,
        integration,
        state,
        stored: () => stored,
        websocket,
        // onHaEventMessage() is protected; the discovery subscription calls it
        async haEvent(evt: HaEventMessage) {
            (
                integration as unknown as {
                    onHaEventMessage(evt: HaEventMessage): void;
                }
            ).onHaEventMessage(evt);
            // Let the store finish
            await new Promise((resolve) => setImmediate(resolve));
        },
        discovery() {
            return (
                integration as unknown as {
                    getDiscoveryPayload(args: {
                        state: State;
                    }): DiscoveryMessage;
                }
            ).getDiscoveryPayload({ state });
        },
    };
}

// An integration with `values` sends it beside the released key
const shapes = [
    {
        shape: 'the released shape',
        valueChange: (value: number | string, version?: number) => ({
            type: HaEvent.ValueChange as const,
            value,
            version,
        }),
        entitySync: (value: number | string, version: number) => ({
            type: HaEvent.EntitySync as const,
            version,
            payload: [{ type: 'state', value }],
        }),
    },
    {
        shape: '`values`',
        valueChange: (value: number | string, version?: number) => ({
            type: HaEvent.ValueChange as const,
            values: { state: value },
            version,
        }),
        entitySync: (value: number | string, version: number) => ({
            type: HaEvent.EntitySync as const,
            version,
            values: { state: value },
        }),
    },
];

describe('InputEntityIntegration', function () {
    it('does not cache a value when Home Assistant rejects the update', async function () {
        const { integration, state, websocket } = createIntegration();
        websocket.send.mockRejectedValue(new Error('Rejected update'));

        await expect(
            integration.updateValue('special / value'),
        ).rejects.toThrow('Rejected update');
        expect(state.setLastPayload).not.toHaveBeenCalled();
    });

    it('does not cache a value when the integration is not loaded', async function () {
        const { integration, state, websocket } = createIntegration(NO_VERSION);

        await expect(integration.updateValue('value')).rejects.toThrow(
            InputError,
        );
        expect(websocket.send).not.toHaveBeenCalled();
        expect(state.setLastPayload).not.toHaveBeenCalled();
    });

    describe.each(shapes)(
        'events in $shape',
        function ({ valueChange, entitySync }) {
            describe('a value set in Home Assistant', function () {
                it('is stored with its version and not sent back', async function () {
                    const { entityConfigNode, haEvent, stored, websocket } =
                        createIntegration(VERSIONED, {
                            state: 1,
                            version: 2,
                            available: false,
                        });

                    await haEvent(valueChange(5, 3));

                    expect(websocket.send).not.toHaveBeenCalled();
                    expect(stored()).toEqual({
                        state: 5,
                        version: 3,
                        available: false,
                    });
                    expect(
                        entityConfigNode.emit,
                    ).toHaveBeenCalledExactlyOnceWith(
                        IntegrationEvent.ValueChange,
                        5,
                        1,
                    );
                });

                it('is stored without a version when the companion sends none', async function () {
                    const { entityConfigNode, haEvent, stored, websocket } =
                        createIntegration(VERSIONED, { state: 1, version: 2 });

                    await haEvent(valueChange(5));

                    expect(websocket.send).not.toHaveBeenCalled();
                    expect(stored()).toEqual({ state: 5 });
                    expect(entityConfigNode.error).toHaveBeenCalledWith(
                        expect.stringContaining('value_change'),
                    );
                });
            });

            describe("a value that can't be stored", function () {
                it('is logged', async function () {
                    const { entityConfigNode, haEvent, state } =
                        createIntegration(VERSIONED);
                    state.setLastPayload.mockRejectedValue(
                        new Error('disk full'),
                    );

                    await haEvent(valueChange(5, 1));

                    await vi.waitFor(() =>
                        expect(entityConfigNode.error).toHaveBeenCalledWith(
                            expect.stringContaining('disk full'),
                        ),
                    );
                });
            });

            describe('entity_sync', function () {
                it('stores the value and version without firing Listen nodes', async function () {
                    const { entityConfigNode, haEvent, stored, websocket } =
                        createIntegration(VERSIONED, { state: 1, version: 1 });

                    await haEvent(entitySync('restored', 4));

                    expect(stored()).toEqual({ state: 'restored', version: 4 });
                    expect(entityConfigNode.emit).not.toHaveBeenCalled();
                    expect(websocket.send).not.toHaveBeenCalled();
                });

                it('ignores an older value', async function () {
                    const { haEvent, stored } = createIntegration(VERSIONED, {
                        state: 7,
                        version: 11,
                    });

                    await haEvent(entitySync(5, 10));

                    expect(stored()).toEqual({ state: 7, version: 11 });
                });
            });

            it('keeps a newer value set in Home Assistant before the reply', async function () {
                const { haEvent, integration, stored, websocket } =
                    createIntegration(VERSIONED, { state: 1, version: 9 });
                let reply!: (value: unknown) => void;
                websocket.send.mockReturnValue(
                    new Promise((resolve) => {
                        reply = resolve;
                    }) as never,
                );

                const update = integration.updateValue(5, false);
                // Home Assistant sends the reply and the value_change together
                await haEvent(valueChange(7, 11));
                reply({ version: 10 });
                await update;

                expect(stored()).toEqual({
                    state: 7,
                    version: 11,
                    available: false,
                });
            });
        },
    );

    describe('events with both shapes', function () {
        it.each([
            {
                name: 'value_change',
                evt: {
                    type: HaEvent.ValueChange,
                    value: 'old key',
                    values: { state: 'new key' },
                    version: 3,
                },
            },
            {
                name: 'entity_sync',
                evt: {
                    type: HaEvent.EntitySync,
                    payload: [{ type: 'state', value: 'old key' }],
                    values: { state: 'new key' },
                    version: 3,
                },
            },
        ])('reads `values` from $name', async function ({ evt }) {
            const { haEvent, stored } = createIntegration();

            await haEvent(evt as HaEventMessage);

            expect(stored()).toEqual({ state: 'new key', version: 3 });
        });
    });

    describe('an incomplete entity_sync', function () {
        it.each([
            {
                name: 'no state',
                evt: {
                    version: 4,
                    payload: [{ type: 'attributes', value: 1 }],
                },
            },
            {
                name: 'no version',
                evt: { payload: [{ type: 'state', value: 1 }] },
            },
            {
                name: 'a negative version',
                evt: { version: -1, payload: [{ type: 'state', value: 1 }] },
            },
            { name: 'neither payload nor values', evt: { version: 4 } },
            { name: 'empty values', evt: { version: 4, values: {} } },
            { name: 'values without a version', evt: { values: { state: 1 } } },
        ])('is ignored with $name', async function ({ evt }) {
            const { entityConfigNode, haEvent, stored } = createIntegration(
                VERSIONED,
                { state: 1, version: 1 },
            );

            await haEvent({
                type: HaEvent.EntitySync,
                ...evt,
            } as HaEventMessage);

            expect(stored()).toEqual({ state: 1, version: 1 });
            expect(entityConfigNode.error).toHaveBeenCalledWith(
                expect.stringContaining('Ignoring entity_sync'),
            );
        });
    });

    describe('a value set in Node-RED', function () {
        it('stores the version from the reply', async function () {
            const { integration, stored, websocket } = createIntegration(
                VERSIONED,
                { state: 1, version: 2, available: true },
            );
            websocket.send.mockResolvedValue({ version: 3 } as never);

            await integration.updateValue(5);

            expect(stored()).toEqual({ state: 5, version: 3, available: true });
        });

        it('drops the version when the reply has none', async function () {
            const { entityConfigNode, integration, stored, websocket } =
                createIntegration(VERSIONED, { state: 1, version: 2 });
            websocket.send.mockResolvedValue(null as never);

            await integration.updateValue(5);

            expect(stored()).toEqual({ state: 5 });
            expect(entityConfigNode.error).toHaveBeenCalledWith(
                expect.stringContaining('nodered/entity reply'),
            );
        });
    });

    describe('Available', function () {
        it('is sent and stored with the value', async function () {
            const { integration, stored, websocket } = createIntegration(
                VERSIONED,
                { state: 1, version: 2 },
            );
            websocket.send.mockResolvedValue({ version: 3 } as never);

            await integration.updateValue(5, false);

            expect(websocket.send).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ state: 5, available: false }),
            );
            expect(stored()).toEqual({
                state: 5,
                version: 3,
                available: false,
            });
        });

        it('is sent on its own, keeping the value', async function () {
            const { integration, stored, websocket } = createIntegration(
                VERSIONED,
                { state: 5, version: 3 },
            );
            websocket.send.mockResolvedValue(null as never);

            await integration.updateAvailable(false);

            const sent = websocket.send.mock.calls[0][0];
            expect(sent).toMatchObject({
                type: 'nodered/entity',
                available: false,
            });
            expect(sent).not.toHaveProperty('state');
            expect(stored()).toEqual({
                state: 5,
                version: 3,
                available: false,
            });
        });
    });

    describe('discovery', function () {
        it('sends the version and availability', function () {
            const { discovery } = createIntegration(VERSIONED, {
                state: 5,
                version: 3,
                available: false,
            });

            expect(discovery()).toMatchObject({
                state: 5,
                version: 3,
                available: false,
            });
        });
    });
});
