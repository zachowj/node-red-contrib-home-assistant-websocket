import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeAll, describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';

import EntityIntegration from '../../../../src/common/integration/EntityIntegration';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import SensorEntityIntegration from '../../../../src/common/integration/SensorEntityIntegration';
import {
    LastPayloadData,
    RuntimeConfig,
} from '../../../../src/common/services/StorageService';
import State from '../../../../src/common/State';
import Status from '../../../../src/common/status/Status';
import { EntityType } from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import { translateKey } from '../../../helpers/translate';

const REJECTED = { code: 'invalid_format', message: 'Not a number' };

function createSetup(
    lastPayload: LastPayloadData | undefined,
    entityType = EntityType.Sensor,
) {
    let stored = lastPayload;
    const state = mock<State>();
    state.getLastPayload.mockImplementation(() => stored);
    state.setLastPayload.mockImplementation(async (payload) => {
        stored = payload;
    });
    let runtimeConfig: RuntimeConfig | undefined;
    state.getRuntimeConfig.mockImplementation(() => runtimeConfig);
    state.setRuntimeConfig.mockImplementation(async (config) => {
        runtimeConfig = config;
    });
    const entityConfigNode = mock<EntityConfigNode>();
    entityConfigNode.id = 'entity_config_node';
    entityConfigNode.config = {
        server: 'server_1',
        entityType,
        resend: true,
        haConfig: [],
    } as unknown as EntityConfigNode['config'];
    entityConfigNode.context.mockReturnValue(mock());
    const websocket = mock<WebsocketAPI>();
    websocket.integrationVersion = '4.2.4';
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus: new EventEmitter(),
    });
    const status = mock<Status>();

    return {
        entityConfigNode,
        homeAssistant,
        state,
        status,
        stored: () => stored,
        websocket,
    };
}

function createSensor(setup: ReturnType<typeof createSetup>) {
    const integration = new SensorEntityIntegration({
        clientEvents: mock(),
        homeAssistant: setup.homeAssistant,
        state: setup.state,
        entityConfigNode: setup.entityConfigNode,
    });
    integration.setStatus(setup.status);
    return integration;
}

// register() is protected; Integration.init() calls it once connected
function register(integration: EntityIntegration) {
    return (integration as unknown as { register(): Promise<void> }).register();
}

describe('registration with a stored state', function () {
    beforeAll(function () {
        const nodeApi = mock<NodeAPI>();
        nodeApi._.mockImplementation(translateKey);
        setRED(nodeApi);
    });

    it('drops a rejected stored state and registers without it', async function () {
        const setup = createSetup({ state: 'abc', attributes: { room: 'a' } });
        setup.websocket.send
            .mockRejectedValueOnce(REJECTED)
            .mockResolvedValueOnce(undefined as never);
        const integration = createSensor(setup);

        await register(integration);

        expect(setup.websocket.send).toHaveBeenCalledTimes(2);
        expect(setup.websocket.send.mock.calls[0][0]).toHaveProperty(
            'state',
            'abc',
        );
        expect(setup.websocket.send.mock.calls[1][0]).not.toHaveProperty(
            'state',
        );
        expect(setup.stored()).toEqual({ attributes: { room: 'a' } });
        expect(setup.entityConfigNode.warn).toHaveBeenCalledWith(
            expect.stringContaining('Not a number'),
        );
        expect(integration.isRegistered).toBe(true);
    });

    it('drops a rejected stored value for a value entity', async function () {
        const setup = createSetup(
            { state: 'c', attributes: {}, version: 3 },
            EntityType.Select,
        );
        // A companion that takes versions at discovery
        setup.websocket.integrationVersion = '5.1.0';
        const unsubscribe = async () => {};
        setup.websocket.subscribeMessage
            .mockRejectedValueOnce(REJECTED)
            .mockResolvedValueOnce(unsubscribe);
        const integration = new InputEntityIntegration({
            clientEvents: mock(),
            homeAssistant: setup.homeAssistant,
            state: setup.state,
            entityConfigNode: setup.entityConfigNode,
        });

        await register(integration);

        expect(setup.websocket.subscribeMessage).toHaveBeenCalledTimes(2);
        expect(setup.websocket.subscribeMessage.mock.calls[0][1]).toMatchObject(
            { state: 'c', version: 3 },
        );
        expect(
            setup.websocket.subscribeMessage.mock.calls[1][1],
        ).not.toHaveProperty('state');
        expect(
            setup.websocket.subscribeMessage.mock.calls[1][1],
        ).not.toHaveProperty('version');
        expect(setup.stored()).toEqual({ attributes: {} });
        expect(integration.isRegistered).toBe(true);
    });

    it('fails without another retry when the retry is rejected too', async function () {
        const setup = createSetup({ state: 'abc' });
        setup.websocket.send.mockRejectedValue(REJECTED);
        const integration = createSensor(setup);

        await register(integration);

        expect(setup.websocket.send).toHaveBeenCalledTimes(2);
        expect(setup.status.setRegistrationFailed).toHaveBeenCalledWith(
            'home-assistant.status.error_registering',
        );
        expect(integration.isRegistered).toBe(false);
    });

    it.each([
        {
            name: 'another error',
            lastPayload: { state: 'abc' },
            error: { code: 'unknown_error', message: 'Unknown error' },
        },
        {
            name: 'a rejection without a stored state',
            lastPayload: { attributes: { room: 'a' } },
            error: REJECTED,
        },
    ])('does not retry after $name', async function ({ lastPayload, error }) {
        const setup = createSetup(lastPayload);
        setup.websocket.send.mockRejectedValue(error);
        const integration = createSensor(setup);

        await register(integration);

        expect(setup.websocket.send).toHaveBeenCalledOnce();
        expect(setup.stored()).toEqual(lastPayload);
        expect(setup.status.setRegistrationFailed).toHaveBeenCalledWith(
            'home-assistant.status.error_registering',
        );
        expect(setup.entityConfigNode.error).toHaveBeenCalledWith(
            `Error registering entity. Error Message: ${error.message}`,
        );
    });
});

describe('registration with an entity ID', function () {
    beforeAll(function () {
        const nodeApi = mock<NodeAPI>();
        nodeApi._.mockImplementation(translateKey);
        setRED(nodeApi);
    });

    function setupWithObjectId(objectId: string) {
        const setup = createSetup(undefined);
        setup.entityConfigNode.config.haConfig = [
            { property: 'name', value: 'Kitchen Light' },
            { property: 'object_id', value: objectId },
        ];
        setup.websocket.send.mockResolvedValue(undefined as never);
        return setup;
    }

    it('sends the entity ID in the discovery config when it is set', async function () {
        const setup = setupWithObjectId('kitchen_main');

        await register(createSensor(setup));

        expect(setup.websocket.send.mock.calls[0][0]).toMatchObject({
            config: { name: 'Kitchen Light', object_id: 'kitchen_main' },
        });
    });

    it('leaves the entity ID out of the discovery config when it is blank', async function () {
        const setup = setupWithObjectId('');

        await register(createSensor(setup));

        const payload = setup.websocket.send.mock.calls[0][0] as {
            config: Record<string, unknown>;
        };
        expect(payload.config).toEqual({ name: 'Kitchen Light' });
    });

    it('keeps the entity ID out of the config saved to node context', async function () {
        const setup = setupWithObjectId('kitchen_main');
        const context = mock<ReturnType<EntityConfigNode['context']>>();
        setup.entityConfigNode.context.mockReturnValue(context);

        await register(createSensor(setup));

        expect(context.set).toHaveBeenCalledWith('haConfig', {
            name: 'Kitchen Light',
        });
    });
});

describe('registration after a runtime change', function () {
    it('sends the changed settings for a sensor', async function () {
        const setup = createSetup(undefined);
        setup.entityConfigNode.config.haConfig = [
            { property: 'name', value: 'Outside' },
            { property: 'icon', value: 'mdi:sun' },
        ];
        setup.websocket.send.mockResolvedValue(undefined as never);
        const integration = createSensor(setup);

        await integration.saveRuntimeHaConfig({
            icon: 'mdi:moon',
            name: undefined,
        });
        await register(integration);

        expect(setup.websocket.send.mock.calls[0][0]).toMatchObject({
            config: { name: 'Outside', icon: 'mdi:moon' },
        });
    });
});
