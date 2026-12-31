import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import InputService from '../../../../src/common/services/InputService';
import { RuntimeConfig } from '../../../../src/common/services/StorageService';
import State from '../../../../src/common/State';
import Status from '../../../../src/common/status/Status';
import { EntityType } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import { ClientState } from '../../../../src/homeAssistant/Websocket';
import { EntityConfigNode } from '../../../../src/nodes/entity-config';
import {
    inputs,
    inputSchema,
    UpdateConfigNode,
    UpdateConfigNodeProperties,
} from '../../../../src/nodes/update-config';
import UpdateConfigController from '../../../../src/nodes/update-config/UpdateConfigController';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';
import { fakeWebsocket } from '../../../helpers/fakeWebsocket';

setupControllerTestHarnessGlobals();

const websocket = fakeWebsocket();
const homeAssistant = new HomeAssistant({
    websocketAPI: websocket,
    httpAPI: mock<HttpAPI>(),
    eventBus: new EventEmitter(),
});

function createIntegration(entityConfigNode: EntityConfigNode) {
    let runtimeConfig: RuntimeConfig | undefined;
    const state = mock<State>();
    state.getRuntimeConfig.mockImplementation(() => runtimeConfig);
    state.setRuntimeConfig.mockImplementation(async (config) => {
        runtimeConfig = config;
    });
    return new InputEntityIntegration({
        clientEvents: mock(),
        homeAssistant,
        state,
        entityConfigNode,
    });
}

// register() is protected; it runs on connect and on every reconnect
function register(integration: InputEntityIntegration) {
    return (integration as unknown as { register(): Promise<void> }).register();
}

/** A number with the limits 0 to 10 and a context that keeps what's set */
function createNumberConfig(id: string) {
    const context = new Map<string, unknown>();
    const node = mock<EntityConfigNode>();
    node.id = id;
    node.config = {
        server: 'server_1',
        entityType: EntityType.Number,
        haConfig: [
            { property: 'min_value', value: 0 },
            { property: 'max_value', value: 10 },
            { property: 'unit_of_measurement', value: '' },
        ],
    } as unknown as EntityConfigNode['config'];
    node.context.mockReturnValue({
        get: (key: string) => context.get(key),
        set: (key: string, value: unknown) => context.set(key, value),
    } as unknown as ReturnType<EntityConfigNode['context']>);
    const integration = createIntegration(node);
    node.integration = integration;
    return { node, integration };
}

function createUpdateConfigNode(integration: InputEntityIntegration) {
    const node = Object.assign(new EventEmitter(), {
        id: 'update_config',
        config: { entityConfig: 'own', outputProperties: [] },
        debug: vi.fn(),
        status: vi.fn(),
    }) as unknown as UpdateConfigNode;
    const status = mock<Status>();
    // eslint-disable-next-line no-new
    new UpdateConfigController({
        inputService: new InputService<UpdateConfigNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        integration,
        node,
        status,
        ...createControllerDependencies(node, homeAssistant),
    });
    const inputHandler = (node as unknown as EventEmitter).listeners(
        'input',
    )[0] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;

    return async (payload: unknown) => {
        const done = vi.fn<NodeDone>();
        await inputHandler({ payload } as NodeMessage, vi.fn(), done);
        return done;
    };
}

describe('UpdateConfigController', function () {
    let own: ReturnType<typeof createNumberConfig>;
    let other: ReturnType<typeof createNumberConfig>;

    beforeEach(function () {
        websocket.send.mockReset().mockResolvedValue(undefined as never);
        websocket.subscribeMessage
            .mockReset()
            .mockResolvedValue(async () => {});
        websocket.connectionState = ClientState.Connected;
        websocket.integrationVersion = '5.1.0';
        websocket.isHomeAssistantRunning = true;
        websocket.waitForIntegration.mockResolvedValue(true);
        own = createNumberConfig('own');
        other = createNumberConfig('other');
        const nodes: Record<string, EntityConfigNode> = {
            own: own.node,
            other: other.node,
        };
        vi.mocked(RED as NodeAPI).nodes = {
            getNode: (id: string) => nodes[id] ?? null,
        } as unknown as NodeAPI['nodes'];
    });

    it('should send number settings and use them for the entity', async function () {
        const input = createUpdateConfigNode(own.integration);

        const done = await input({
            minValue: -5,
            maxValue: 50,
            stepValue: 5,
            mode: 'box',
            unitOfMeasurement: '%',
        });

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(websocket.send).toHaveBeenCalledExactlyOnceWith({
            type: 'nodered/entity/update_config',
            server_id: 'server_1',
            node_id: 'own',
            config: {
                min_value: -5,
                max_value: 50,
                step_value: 5,
                mode: 'box',
                unit_of_measurement: '%',
            },
        });
        expect(
            own.integration.getEntityHomeAssistantConfigValue('min_value'),
        ).toBe(-5);
        expect(
            own.integration.getEntityHomeAssistantConfigValue('max_value'),
        ).toBe(50);
    });

    it('should keep the limits of its own entity when payload.id is another one', async function () {
        const input = createUpdateConfigNode(own.integration);

        await input({ id: 'other', maxValue: 50 });

        expect(websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({ node_id: 'other' }),
        );
        expect(
            own.integration.getEntityHomeAssistantConfigValue('max_value'),
        ).toBe(10);
        expect(own.integration.getHaConfigFromContext()).toBeUndefined();
        expect(other.integration.getHaConfigFromContext()).toEqual({
            max_value: 50,
        });
    });

    it('should not send or store limits that are not numbers', async function () {
        const input = createUpdateConfigNode(own.integration);

        const done = await input({ maxValue: '50' });

        expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        expect(websocket.send).not.toHaveBeenCalled();
        expect(own.integration.getHaConfigFromContext()).toBeUndefined();
    });

    it.each([
        [EntityType.Number, { options: ['one'] }],
        [EntityType.Select, { maxValue: 5 }],
        [EntityType.Text, { mode: 'box' }],
        [EntityType.Sensor, { unitOfMeasurement: '%' }],
    ])(
        'should not update a %s entity with %o',
        async function (entityType, payload) {
            other.node.config.entityType = entityType;
            const input = createUpdateConfigNode(own.integration);

            const done = await input({ id: 'other', name: 'New', ...payload });

            expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
            expect(websocket.send).not.toHaveBeenCalled();
            expect(other.integration.getHaConfigFromContext()).toBeUndefined();
        },
    );

    it.each([
        ['both limits cross', { minValue: 5, maxValue: 1 }],
        ['both limits are equal', { minValue: 5, maxValue: 5 }],
        ['the minimum passes the current maximum', { minValue: 30 }],
        ['the maximum passes the current minimum', { maxValue: -1 }],
    ])('should not update a number when %s', async function (_, payload) {
        const input = createUpdateConfigNode(own.integration);

        const done = await input(payload);

        expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        expect(websocket.send).not.toHaveBeenCalled();
    });

    it('should check a limit against the one set at runtime', async function () {
        const input = createUpdateConfigNode(own.integration);
        await input({ minValue: 0, maxValue: 50 });

        expect(await input({ minValue: 30 })).toHaveBeenCalledExactlyOnceWith();
        expect(await input({ maxValue: 20 })).toHaveBeenCalledExactlyOnceWith(
            expect.any(Error),
        );
    });

    it('should check a limit against the default when the other is not set', async function () {
        own.node.config.haConfig = [];
        const input = createUpdateConfigNode(own.integration);

        expect(await input({ minValue: 100 })).toHaveBeenCalledExactlyOnceWith(
            expect.any(Error),
        );
        expect(await input({ maxValue: 0 })).toHaveBeenCalledExactlyOnceWith(
            expect.any(Error),
        );
        expect(await input({ minValue: 99 })).toHaveBeenCalledExactlyOnceWith();
    });

    it('should update the options of a select entity', async function () {
        other.node.config.entityType = EntityType.Select;
        const input = createUpdateConfigNode(own.integration);

        const done = await input({ id: 'other', options: ['one'] });

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(websocket.send).toHaveBeenCalledWith(
            expect.objectContaining({ config: { options: ['one'] } }),
        );
    });

    it('should update a name whatever the entity type', async function () {
        other.node.config.entityType = EntityType.Sensor;
        const input = createUpdateConfigNode(own.integration);

        const done = await input({ id: 'other', name: 'New' });

        expect(done).toHaveBeenCalledExactlyOnceWith();
    });

    it('should update a node that is not an entity config', async function () {
        const legacy = { id: 'other', config: {} };
        vi.mocked(RED as NodeAPI).nodes = {
            getNode: () => legacy,
        } as unknown as NodeAPI['nodes'];
        const input = createUpdateConfigNode(own.integration);

        const done = await input({ id: 'other', name: 'New' });

        expect(done).toHaveBeenCalledExactlyOnceWith();
        expect(websocket.send).toHaveBeenCalledOnce();
    });

    it('should send runtime settings again when the entity is registered again', async function () {
        const input = createUpdateConfigNode(own.integration);
        await input({ maxValue: 50, unitOfMeasurement: '%' });
        await input({ maxValue: 60, name: 'New' });

        await register(own.integration);

        const config = {
            min_value: 0,
            max_value: 60,
            unit_of_measurement: '%',
            name: 'New',
        };
        expect(websocket.subscribeMessage.mock.calls[0][1]).toMatchObject({
            config,
        });
        expect(own.integration.getHaConfigFromContext()).toEqual(config);
        expect(own.integration.state.getRuntimeConfig()).toEqual({
            max_value: { value: 60, editorValue: 10 },
            unit_of_measurement: { value: '%', editorValue: undefined },
            name: { value: 'New', editorValue: undefined },
        });
    });

    it('should not register an entity with empty settings', async function () {
        const input = createUpdateConfigNode(own.integration);
        await input({ name: '', icon: '', entityPicture: '' });

        await register(own.integration);

        expect(
            (
                websocket.subscribeMessage.mock.calls[0][1] as unknown as {
                    config: unknown;
                }
            ).config,
        ).toEqual({ min_value: 0, max_value: 10 });
    });

    it('should go back to the editor settings when the entity config is deployed', async function () {
        const input = createUpdateConfigNode(own.integration);
        await input({ maxValue: 50, unitOfMeasurement: '%' });

        // A deploy creates a new integration and state, with the same node context
        await register(createIntegration(own.node));

        const config = { min_value: 0, max_value: 10 };
        expect(
            (
                websocket.subscribeMessage.mock.calls[0][1] as unknown as {
                    config: unknown;
                }
            ).config,
        ).toEqual(config);
        expect(own.integration.getHaConfigFromContext()).toEqual(config);
    });

    describe('reset', function () {
        const lastConfig = () =>
            (
                websocket.send.mock.lastCall?.[0] as unknown as {
                    config: unknown;
                }
            ).config;

        it('should send the editor settings of what was changed', async function () {
            const input = createUpdateConfigNode(own.integration);
            await input({ maxValue: 50, stepValue: 5, icon: 'mdi:fan' });
            websocket.send.mockClear();

            const done = await input({ reset: true });

            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(websocket.send).toHaveBeenCalledOnce();
            // The step and icon are blank in the editor
            expect(lastConfig()).toEqual({
                max_value: 10,
                step_value: 1,
                icon: null,
            });
            expect(websocket.subscribeMessage).not.toHaveBeenCalled();
            expect(own.integration.getRuntimeHaConfig()).toEqual({});
            expect(own.integration.getHaConfigFromContext()).toEqual({
                min_value: 0,
                max_value: 10,
            });
        });

        it('should use the settings sent with it', async function () {
            const input = createUpdateConfigNode(own.integration);
            await input({ minValue: 40, maxValue: 50, name: 'New' });
            websocket.send.mockClear();

            // 20 only fits with the minimum in the editor
            const done = await input({ reset: true, maxValue: 20, name: '' });

            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(websocket.send).toHaveBeenCalledOnce();
            expect(lastConfig()).toEqual({
                min_value: 0,
                max_value: 20,
                name: null,
            });
            expect(own.integration.getRuntimeHaConfig()).toEqual({
                max_value: 20,
            });
        });

        it.each([
            ['a limit sent with it crosses the default', { minValue: 30 }],
            ['Home Assistant rejects the update', {}],
        ])('should keep the changes when %s', async function (_, payload) {
            const input = createUpdateConfigNode(own.integration);
            await input({ maxValue: 50 });
            websocket.send.mockRejectedValue(new Error('failed'));

            const done = await input({ reset: true, ...payload });

            expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
            expect(own.integration.getRuntimeHaConfig()).toEqual({
                max_value: 50,
            });
        });

        it('should send nothing when nothing was changed', async function () {
            const input = createUpdateConfigNode(own.integration);

            const done = await input({ reset: true });

            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(websocket.send).not.toHaveBeenCalled();
        });

        it('should update without a reset when it is false', async function () {
            const input = createUpdateConfigNode(own.integration);
            await input({ maxValue: 50 });

            await input({ reset: false, icon: 'mdi:fan' });

            expect(lastConfig()).toEqual({ icon: 'mdi:fan' });
            expect(own.integration.getRuntimeHaConfig()).toEqual({
                max_value: 50,
                icon: 'mdi:fan',
            });
        });

        it('should fail when there is no such entity config', async function () {
            const input = createUpdateConfigNode(own.integration);

            const done = await input({ id: 'missing', reset: true });

            expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
            expect(websocket.send).not.toHaveBeenCalled();
        });
    });
});
