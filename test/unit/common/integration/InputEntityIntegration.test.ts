import { EventEmitter } from 'events';
import { describe, expect, it } from 'vitest';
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
const UNVERSIONED = '5.0.0';

function createIntegration(
    integrationVersion = UNVERSIONED,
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

    describe('a value set in Home Assistant', function () {
        it('is stored with its version and not sent back', async function () {
            const { entityConfigNode, haEvent, stored, websocket } =
                createIntegration(VERSIONED, {
                    state: 1,
                    version: 2,
                    available: false,
                });

            await haEvent({
                type: HaEvent.ValueChange,
                value: 5,
                version: 3,
            });

            expect(websocket.send).not.toHaveBeenCalled();
            expect(stored()).toEqual({
                state: 5,
                version: 3,
                available: false,
            });
            expect(entityConfigNode.emit).toHaveBeenCalledExactlyOnceWith(
                IntegrationEvent.ValueChange,
                5,
                1,
            );
        });

        it('is stored without a version when the companion sends none', async function () {
            const { entityConfigNode, haEvent, stored, websocket } =
                createIntegration(VERSIONED, { state: 1, version: 2 });

            await haEvent({ type: HaEvent.ValueChange, value: 5 });

            expect(websocket.send).not.toHaveBeenCalled();
            expect(stored()).toEqual({ state: 5 });
            expect(entityConfigNode.error).toHaveBeenCalledWith(
                expect.stringContaining('value_change'),
            );
        });

        it('is sent back to an older companion', async function () {
            const { entityConfigNode, haEvent, stored, websocket } =
                createIntegration(UNVERSIONED, { state: 1 });
            websocket.send.mockResolvedValue(null as never);

            await haEvent({ type: HaEvent.ValueChange, value: 5 });

            expect(websocket.send).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ type: 'nodered/entity', state: 5 }),
            );
            expect(stored()).toEqual({ state: 5 });
            expect(entityConfigNode.emit).toHaveBeenCalledExactlyOnceWith(
                IntegrationEvent.ValueChange,
                5,
                1,
            );
        });
    });

    describe('entity_sync', function () {
        it('stores the value and version without firing Listen nodes', async function () {
            const { entityConfigNode, haEvent, stored, websocket } =
                createIntegration(VERSIONED, { state: 1, version: 1 });

            await haEvent({
                type: HaEvent.EntitySync,
                version: 4,
                payload: [{ type: 'state', value: 'restored' }],
            });

            expect(stored()).toEqual({ state: 'restored', version: 4 });
            expect(entityConfigNode.emit).not.toHaveBeenCalled();
            expect(websocket.send).not.toHaveBeenCalled();
        });

        it('ignores an older value', async function () {
            const { haEvent, stored } = createIntegration(VERSIONED, {
                state: 7,
                version: 11,
            });

            await haEvent({
                type: HaEvent.EntitySync,
                version: 10,
                payload: [{ type: 'state', value: 5 }],
            });

            expect(stored()).toEqual({ state: 7, version: 11 });
        });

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
            { name: 'no payload', evt: { version: 4 } },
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

        it('drops the version on an older companion', async function () {
            const { entityConfigNode, integration, stored, websocket } =
                createIntegration(UNVERSIONED, { state: 1, version: 2 });
            websocket.send.mockResolvedValue(null as never);

            await integration.updateValue(5);

            expect(stored()).toEqual({ state: 5 });
            expect(entityConfigNode.error).not.toHaveBeenCalled();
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
            await haEvent({ type: HaEvent.ValueChange, value: 7, version: 11 });
            reply({ version: 10 });
            await update;

            expect(stored()).toEqual({
                state: 7,
                version: 11,
                available: false,
            });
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

        it('is neither sent nor stored for an older companion', async function () {
            const { integration, stored, websocket } = createIntegration(
                UNVERSIONED,
                { state: 1 },
            );
            websocket.send.mockResolvedValue(null as never);

            await integration.updateValue(5, false);

            expect(websocket.send.mock.calls[0][0]).not.toHaveProperty(
                'available',
            );
            expect(stored()).toEqual({ state: 5 });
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

        it('is refused on its own for an older companion', async function () {
            const { integration, state, websocket } = createIntegration(
                UNVERSIONED,
                { state: 5 },
            );

            await expect(integration.updateAvailable(false)).rejects.toThrow(
                InputError,
            );
            expect(websocket.send).not.toHaveBeenCalled();
            expect(state.setLastPayload).not.toHaveBeenCalled();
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

        it('leaves out the version and availability for an older companion', function () {
            const { discovery } = createIntegration(UNVERSIONED, {
                state: 5,
                version: 3,
                available: false,
            });

            const payload = discovery();

            expect(payload).toHaveProperty('state', 5);
            expect(payload).not.toHaveProperty('version');
            expect(payload).not.toHaveProperty('available');
        });
    });
});
