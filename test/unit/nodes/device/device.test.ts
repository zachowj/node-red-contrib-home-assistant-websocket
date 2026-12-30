import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import ClientEvents from '../../../../src/common/events/ClientEvents';
import InputService from '../../../../src/common/services/InputService';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import State from '../../../../src/common/State';
import Status from '../../../../src/common/status/Status';
import {
    DeviceCapabilityType,
    NodeType,
    TimeUnit,
} from '../../../../src/const';
import { setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import { ClientState } from '../../../../src/homeAssistant/Websocket';
import { DeviceNode, DeviceNodeProperties } from '../../../../src/nodes/device';
import { DeviceType } from '../../../../src/nodes/device/const';
import DeviceActionController from '../../../../src/nodes/device/DeviceActionController';
import DeviceIntegration from '../../../../src/nodes/device/DeviceIntegration';
import {
    DeviceValueType,
    HassDeviceCapability,
} from '../../../../src/types/home-assistant';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';
import { fakeWebsocket } from '../../../helpers/fakeWebsocket';

function createDeviceNode(
    deviceType: DeviceType,
    capabilities: HassDeviceCapability[],
) {
    const node = mock<DeviceNode>();
    node.id = 'device-node-1';
    node.on.mockReturnValue(node);
    node.config = {
        id: 'device-node-1',
        name: 'Device',
        z: 'flow-1',
        type: NodeType.Device,
        version: 1,
        deviceType,
        device: 'dev-1',
        event: {
            device_id: 'dev-1',
            domain: 'knx',
            entity_id: '',
            metadata: {},
            platform: 'device',
            type: 'telegram',
        },
        capabilities,
        outputProperties: [],
        exposeAsEntityConfig: '',
    } as DeviceNodeProperties;
    return node;
}

function createHomeAssistant() {
    const websocket = fakeWebsocket();
    websocket.integrationVersion = '5.1.0';
    websocket.connectionState = ClientState.Connected;
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus: new EventEmitter(),
    });
    return { homeAssistant, websocket };
}

describe('Device node server payload building', () => {
    beforeAll(() => {
        const nodeApi = mockDeep<NodeAPI>();
        nodeApi._.mockImplementation((key: string) => key);
        setRED(nodeApi);
    });

    it('builds KNX trigger payload with destination array and incoming: false', async () => {
        const capabilities: HassDeviceCapability[] = [
            {
                name: 'destination',
                type: DeviceCapabilityType.Select,
                value: ['1/1/1', '1/1/2'],
            },
            {
                name: 'group_value_write',
                type: DeviceCapabilityType.Boolean,
                value: true,
            },
            {
                name: 'incoming',
                type: DeviceCapabilityType.Boolean,
                value: false,
            },
        ];
        const node = createDeviceNode(DeviceType.Trigger, capabilities);
        const { homeAssistant, websocket } = createHomeAssistant();
        const integration = new DeviceIntegration({
            node,
            clientEvents: mock<ClientEvents>(),
            homeAssistant,
            state: mock<State>(),
        });
        integration.setStatus(mock<Status>());

        await (
            integration as unknown as { register(): Promise<void> }
        ).register();

        expect(websocket.subscribeMessage).toHaveBeenCalledWith(
            expect.any(Function),
            expect.objectContaining({
                type: 'nodered/device/trigger',
                node_id: 'device-node-1',
                device_trigger: expect.objectContaining({
                    domain: 'knx',
                    type: 'telegram',
                    destination: ['1/1/1', '1/1/2'],
                    group_value_write: true,
                    incoming: false,
                }),
            }),
            { resubscribe: false },
        );
    });

    it('builds trigger payload with selector and legacy types', async () => {
        const capabilities: HassDeviceCapability[] = [
            { name: 'level', type: DeviceCapabilityType.Number, value: 42 },
            { name: 'label', type: DeviceCapabilityType.Text, value: 'hi' },
            {
                name: 'hold',
                type: DeviceCapabilityType.Duration,
                value: { hours: 0, minutes: 5, seconds: 10 },
            },
            { name: 'mode', type: DeviceCapabilityType.Select, value: 'slow' },
            {
                name: 'for',
                type: DeviceCapabilityType.PositiveTimePeriod,
                value: 3,
                unit: TimeUnit.Minutes,
            },
            { name: 'above', type: DeviceCapabilityType.Float, value: '1.5' },
        ];
        const node = createDeviceNode(DeviceType.Trigger, capabilities);
        const { homeAssistant, websocket } = createHomeAssistant();
        const integration = new DeviceIntegration({
            node,
            clientEvents: mock<ClientEvents>(),
            homeAssistant,
            state: mock<State>(),
        });
        integration.setStatus(mock<Status>());

        await (
            integration as unknown as { register(): Promise<void> }
        ).register();

        const payload = websocket.subscribeMessage.mock.calls[0][1] as {
            device_trigger: Record<string, unknown>;
        };
        expect(payload.device_trigger).toMatchObject({
            level: 42,
            label: 'hi',
            hold: { hours: 0, minutes: 5, seconds: 10 },
            mode: 'slow',
            for: { minutes: 3 },
            above: 1.5,
        });
    });

    it('builds action payload with selector capability types', async () => {
        const capabilities: HassDeviceCapability[] = [
            {
                name: 'enabled',
                type: DeviceCapabilityType.Boolean,
                value: false,
            },
            { name: 'level', type: DeviceCapabilityType.Number, value: 75 },
            { name: 'label', type: DeviceCapabilityType.Text, value: 'msg' },
            {
                name: 'targets',
                type: DeviceCapabilityType.Select,
                value: ['a', 'b'],
            },
            {
                name: 'hold',
                type: DeviceCapabilityType.Duration,
                value: { seconds: 15 },
            },
        ];
        const node = createDeviceNode(DeviceType.Action, capabilities);
        const { homeAssistant, websocket } = createHomeAssistant();
        const controller = new DeviceActionController({
            node,
            status: mock<Status>(),
            homeAssistant,
            inputService: new InputService<DeviceNodeProperties>({
                nodeConfig: node.config,
            }),
            jsonataService: mock<JSONataService>(),
            nodeRedContextService: mock<NodeRedContextService>(),
            typedInputService: mock<TypedInputService>(),
        });
        const message: NodeMessage = { _msgid: '1' };
        const send = vi.fn() as unknown as NodeSend;
        const done = vi.fn() as unknown as NodeDone;

        await controller.onInput({
            message,
            parsedMessage: {},
            send,
            done,
        });

        expect(websocket.send).toHaveBeenCalledWith({
            type: 'nodered/device/action',
            action: expect.objectContaining({
                enabled: false,
                level: 75,
                label: 'msg',
                targets: ['a', 'b'],
                hold: { seconds: 15 },
            }),
        });
        expect(done).toHaveBeenCalled();
    });
});

describe('Device action typed values', () => {
    beforeAll(() => {
        const nodeApi = mockDeep<NodeAPI>();
        nodeApi._.mockImplementation((key: string) => key);
        setRED(nodeApi);
    });

    async function sendAction(capabilities: HassDeviceCapability[]) {
        const node = createDeviceNode(DeviceType.Action, capabilities);
        const { homeAssistant, websocket } = createHomeAssistant();
        const context = mock<NodeRedContextService>();
        context.get.mockImplementation(
            (location, property) =>
                ({
                    'msg.level': '12.5',
                    'msg.note': 7,
                    'msg.empty': '',
                    'msg.object': { a: 1 },
                    'msg.word': 'loud',
                    'msg.yes': 'on',
                    'msg.zero': 0,
                    'msg.false': false,
                    'msg.mode': 'short',
                    'msg.modes': ['a', 2],
                    'msg.seconds': '90',
                    'msg.period': { hours: 1, minutes: '30' },
                    'msg.negative': -1,
                    'msg.weeks': { weeks: 1 },
                    'msg.blank': {},
                    'msg.mixed': ['a', {}],
                    'flow.level': 3,
                    'global.note': 'from global',
                })[`${location}.${property}`],
        );
        context.getEnv.mockImplementation((name) =>
            name === 'LEVEL' ? '80' : '',
        );
        const jsonataService = mock<JSONataService>();
        jsonataService.evaluate.mockImplementation(async (expression) => {
            if (expression === '(') throw new Error('bad expression');
            const reason: unknown = 'not an Error';
            if (expression === ')') throw reason;
            return 2 * 21;
        });
        const controller = new DeviceActionController({
            node,
            status: mock<Status>(),
            homeAssistant,
            inputService: new InputService<DeviceNodeProperties>({
                nodeConfig: node.config,
            }),
            jsonataService,
            nodeRedContextService: context,
            typedInputService: new TypedInputService({
                nodeConfig: node.config,
                context,
                jsonata: jsonataService,
            }),
        });
        const run = () =>
            controller.onInput({
                message: { _msgid: '1' },
                parsedMessage: {},
                send: vi.fn() as unknown as NodeSend,
                done: vi.fn() as unknown as NodeDone,
            });
        return { run, websocket };
    }

    const capability = (
        type: DeviceCapabilityType,
        valueType: DeviceValueType,
        value: unknown,
        name = 'field',
    ): HassDeviceCapability => ({ name, type, valueType, value });
    const {
        Number: NUMBER,
        Float,
        Integer,
        Text,
        String: STRING,
    } = DeviceCapabilityType;

    it('reads number and text fields when it sends the action', async () => {
        const { run, websocket } = await sendAction([
            capability(NUMBER, 'msg', 'level', 'a'),
            capability(Float, 'flow', 'level', 'b'),
            capability(Integer, 'env', 'LEVEL', 'c'),
            capability(NUMBER, 'jsonata', '2 * 21', 'd'),
            capability(Text, 'msg', 'note', 'e'),
            capability(STRING, 'global', 'note', 'f'),
            capability(Text, 'value', 'msg.note', 'g'),
            capability(NUMBER, 'value', 5, 'h'),
        ]);

        await run();

        expect(websocket.send).toHaveBeenCalledWith({
            type: 'nodered/device/action',
            action: expect.objectContaining({
                a: 12.5,
                b: 3,
                c: 80,
                d: 42,
                e: '7',
                f: 'from global',
                g: 'msg.note',
                h: 5,
            }),
        });
    });

    it('reads boolean, select and duration fields', async () => {
        const { Boolean: BOOL, Select, Duration } = DeviceCapabilityType;
        const { PositiveTimePeriod } = DeviceCapabilityType;
        const { run, websocket } = await sendAction([
            capability(BOOL, 'msg', 'yes', 'a'),
            capability(BOOL, 'msg', 'zero', 'b'),
            capability(BOOL, 'msg', 'false', 'c'),
            capability(Select, 'msg', 'mode', 'd'),
            capability(Select, 'msg', 'modes', 'e'),
            capability(Duration, 'msg', 'seconds', 'f'),
            capability(Duration, 'msg', 'period', 'g'),
            capability(PositiveTimePeriod, 'msg', 'seconds', 'h'),
            capability(Select, 'value', ['x'], 'i'),
        ]);

        await run();

        expect(websocket.send).toHaveBeenCalledWith({
            type: 'nodered/device/action',
            action: expect.objectContaining({
                a: true,
                b: false,
                c: false,
                d: 'short',
                e: ['a', '2'],
                f: { seconds: 90 },
                g: { hours: 1, minutes: 30 },
                h: { seconds: 90 },
                i: ['x'],
            }),
        });
    });

    it('sends what it read for a kind it does not know', async () => {
        const { run, websocket } = await sendAction([
            capability('constant' as DeviceCapabilityType, 'msg', 'modes'),
        ]);

        await run();

        expect(websocket.send).toHaveBeenCalledWith({
            type: 'nodered/device/action',
            action: expect.objectContaining({ field: ['a', 2] }),
        });
    });

    it('sends an action that has no capabilities', async () => {
        const { run, websocket } = await sendAction(
            undefined as unknown as HassDeviceCapability[],
        );

        await run();

        expect(websocket.send).toHaveBeenCalled();
    });

    it('sends a time period as a dictionary of its unit', async () => {
        const period = (name: string, unit?: TimeUnit) => ({
            name,
            type: DeviceCapabilityType.PositiveTimePeriod,
            value: 3,
            unit,
        });
        const { run, websocket } = await sendAction([
            period('for', TimeUnit.Minutes),
            period('delay'),
        ]);

        await run();

        expect(websocket.send).toHaveBeenCalledWith({
            type: 'nodered/device/action',
            action: expect.objectContaining({
                for: { minutes: 3 },
                delay: { seconds: 3 },
            }),
        });
    });

    it.each([
        [NUMBER, 'msg', 'missing', 'ha-device.error.field_no_value'],
        [Text, 'msg', 'missing', 'ha-device.error.field_no_value'],
        [Text, 'env', 'UNSET', 'ha-device.error.field_no_value'],
        [NUMBER, 'msg', 'empty', 'ha-device.error.field_not_number'],
        [NUMBER, 'msg', 'word', 'ha-device.error.field_not_number'],
        [NUMBER, 'msg', 'object', 'ha-device.error.field_not_number'],
        [Text, 'msg', 'object', 'ha-device.error.field_not_text'],
        [NUMBER, 'jsonata', '(', 'ha-device.error.field_read_failed'],
        [NUMBER, 'jsonata', ')', 'ha-device.error.field_read_failed'],
        [
            DeviceCapabilityType.Select,
            'msg',
            'mixed',
            'ha-device.error.field_not_option',
        ],
        [NUMBER, 'msg', undefined, 'ha-device.error.field_no_value'],
        [
            DeviceCapabilityType.Boolean,
            'msg',
            'word',
            'ha-device.error.field_not_boolean',
        ],
        [
            DeviceCapabilityType.Boolean,
            'msg',
            'empty',
            'ha-device.error.field_not_boolean',
        ],
        [
            DeviceCapabilityType.Select,
            'msg',
            'object',
            'ha-device.error.field_not_option',
        ],
        [
            DeviceCapabilityType.Select,
            'msg',
            'empty',
            'ha-device.error.field_not_option',
        ],
        [
            DeviceCapabilityType.Duration,
            'msg',
            'word',
            'ha-device.error.field_not_duration',
        ],
        [
            DeviceCapabilityType.Duration,
            'msg',
            'negative',
            'ha-device.error.field_not_duration',
        ],
        [
            DeviceCapabilityType.Duration,
            'msg',
            'weeks',
            'ha-device.error.field_not_duration',
        ],
        [
            DeviceCapabilityType.Duration,
            'msg',
            'blank',
            'ha-device.error.field_not_duration',
        ],
        [
            DeviceCapabilityType.PositiveTimePeriod,
            'msg',
            'missing',
            'ha-device.error.field_no_value',
        ],
    ] as const)(
        'sends nothing when a %s field cannot be read from %s %s',
        async (type, valueType, value, error) => {
            const { run, websocket } = await sendAction([
                capability(type, valueType, value),
            ]);

            await expect(run()).rejects.toMatchObject({
                name: 'InputError',
                message: error,
            });
            expect(websocket.send).not.toHaveBeenCalled();
        },
    );
});
