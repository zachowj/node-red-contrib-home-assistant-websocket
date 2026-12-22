import { afterEach, describe, expect, it } from 'vitest';

import BidirectionalEntityIntegration from '../../../../src/common/integration/BidirectionalEntityIntegration';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import SensorEntityIntegration from '../../../../src/common/integration/SensorEntityIntegration';
import deviceConfigNode from '../../../../src/nodes/device-config';
import {
    buildNode,
    closeAllNodes,
    createEntityConfig,
    createServer,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

afterEach(async () => {
    await closeAllNodes();
});

describe('entity config node', function () {
    it.each([
        ['binary_sensor', SensorEntityIntegration],
        ['sensor', SensorEntityIntegration],
        ['button', BidirectionalEntityIntegration],
        ['switch', BidirectionalEntityIntegration],
        ['number', InputEntityIntegration],
        ['select', InputEntityIntegration],
        ['text', InputEntityIntegration],
        ['time', InputEntityIntegration],
    ])(
        'uses the right integration for a %s',
        function (entityType, integration) {
            createServer();
            const node = createEntityConfig('number', 'number-entity', {
                entityType,
            }) as any;

            expect(node.integration).toBeInstanceOf(integration);
        },
    );

    it('throws for an unknown entity type', function () {
        createServer();

        expect(() =>
            createEntityConfig('number', 'number-entity', {
                entityType: 'unknown',
            }),
        ).toThrow('Unknown entity type: unknown');
    });

    it('throws without a server config node', function () {
        expect(() =>
            createEntityConfig('number', 'number-entity', {
                server: 'missing',
            }),
        ).toThrow('Invalid server config');
    });

    it('builds with a device config node', function () {
        createServer();
        const device = buildNode(deviceConfigNode, {
            id: 'device_config',
            type: 'ha-device-config',
            name: 'Kitchen',
            hwVersion: '',
            manufacturer: '',
            model: '',
            swVersion: '',
        });
        const node = createEntityConfig('number', 'number-entity', {
            deviceConfig: 'device_config',
        }) as any;

        expect(device.config.name).toBe('Kitchen');
        expect(device.config.version).toBeGreaterThanOrEqual(0);
        expect(node.integration).toBeInstanceOf(InputEntityIntegration);
    });

    describe('runtime config after a redeploy', function () {
        const runtimeConfig = {
            // Its editor value is unchanged, so the runtime value is kept
            name: { value: 'Changed', editorValue: 'number-entity name' },
            // Edited in the editor since, so the editor value wins
            icon: { value: 'mdi:runtime', editorValue: 'mdi:old' },
        };

        it('keeps the settings that were not edited since', async function () {
            createServer();
            const before = createEntityConfig('number', 'number-entity', {
                id: 'persisted-entity',
                persistConfig: true,
            }) as any;
            await before.state.ready;
            await before.state.setRuntimeConfig(runtimeConfig);
            await closeAllNodes();

            createServer();
            const after = createEntityConfig('number', 'number-entity', {
                id: 'persisted-entity',
                persistConfig: true,
            }) as any;

            expect(after.state.getRuntimeConfig()).toEqual({
                name: runtimeConfig.name,
            });
        });

        it('forgets them when the config is not persisted', async function () {
            createServer();
            const before = createEntityConfig('number', 'number-entity', {
                id: 'unpersisted-entity',
            }) as any;
            await before.state.ready;
            await before.state.setRuntimeConfig(runtimeConfig);
            await closeAllNodes();

            createServer();
            const after = createEntityConfig('number', 'number-entity', {
                id: 'unpersisted-entity',
            }) as any;

            expect(after.state.getRuntimeConfig()).toBeUndefined();
        });
    });
});
