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
import WebsocketAPI, {
    ClientState,
} from '../../../../src/homeAssistant/Websocket';
import { DeviceNode, DeviceNodeProperties } from '../../../../src/nodes/device';
import { DeviceType } from '../../../../src/nodes/device/const';
import DeviceActionController from '../../../../src/nodes/device/DeviceActionController';
import DeviceIntegration from '../../../../src/nodes/device/DeviceIntegration';
import { HassDeviceCapability } from '../../../../src/types/home-assistant';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';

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
    const websocket = mock<WebsocketAPI>();
    websocket.integrationVersion = '4.2.4';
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
