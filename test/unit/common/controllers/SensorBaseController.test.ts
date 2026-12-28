import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import SensorBaseController, {
    SensorBaseNode,
    SensorBaseNodeProperties,
} from '../../../../src/common/controllers/SensorBaseController';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import { inputs, inputSchema } from '../../../../src/nodes/binary-sensor';

class TestNode extends EventEmitter {
    config: SensorBaseNodeProperties;
    debug = vi.fn();

    constructor(config: SensorBaseNodeProperties) {
        super();
        this.config = config;
    }
}

class TestSensorController extends SensorBaseController<
    SensorBaseNode,
    SensorBaseNodeProperties
> {}

describe('SensorBaseController', function () {
    it('ignores message overrides when inputOverride is block', function () {
        const node = new TestNode({
            state: 'payload.selected',
            stateType: 'msg',
            available: 'true',
            availableType: 'bool',
            attributes: [],
            inputOverride: 'block',
        } as SensorBaseNodeProperties);
        const homeAssistant = mock<HomeAssistant>();
        const inputService = new InputService<SensorBaseNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        });

        const controller = new TestSensorController({
            node: node as unknown as SensorBaseNode,
            status: mock<Status>(),
            inputService,
            ...createControllerDependencies(
                node as unknown as SensorBaseNode,
                homeAssistant,
            ),
        });
        expect(controller).toBeInstanceOf(TestSensorController);

        const parsedMessage = inputService.parse({
            payload: {
                state: { text: 'not the configured state' },
                selected: 'configured state',
            },
        });

        expect(parsedMessage.state.value).toBe('payload.selected');
        expect(() => inputService.validate(parsedMessage)).not.toThrow();
    });

    it('reports an attribute that cannot be resolved', async function () {
        setRED({ _: (key: string) => key } as unknown as NodeAPI);
        const node = new TestNode({
            available: 'true',
            availableType: 'bool',
            attributes: [
                { property: 'broken', value: '$$', valueType: 'jsonata' },
            ],
        } as unknown as SensorBaseNodeProperties);
        const homeAssistant = mock<HomeAssistant>();
        const dependencies = createControllerDependencies(
            node as unknown as SensorBaseNode,
            homeAssistant,
        );
        // the state resolves; only the attribute fails
        vi.spyOn(dependencies.typedInputService, 'getValue').mockImplementation(
            async (value) => {
                if (value === '$$') throw new Error('bad expression');
                return value;
            },
        );
        const inputService = mock<InputService<SensorBaseNodeProperties>>();
        const parsedMessage = {
            state: { value: 'on', source: 'config' },
            stateType: { value: 'str', source: 'config' },
            available: { value: 'true', source: 'config' },
            availableType: { value: 'bool', source: 'config' },
            attributes: { value: node.config.attributes, source: 'config' },
        };
        const controller = new TestSensorController({
            node: node as unknown as SensorBaseNode,
            status: mock<Status>(),
            inputService,
            ...dependencies,
        });

        await expect(
            controller.onSet({
                message: {},
                parsedMessage,
                send: vi.fn(),
                done: vi.fn(),
            } as any),
        ).rejects.toThrow('home-assistant.error.attribute');
    });
});
