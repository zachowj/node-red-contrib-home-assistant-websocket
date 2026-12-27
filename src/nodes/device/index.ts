import { createControllerDependencies } from '../../common/controllers/helpers';
import ConfigError from '../../common/errors/ConfigError';
import Events from '../../common/events/Events';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import { IntegrationEvent } from '../../common/integration/Integration';
import InputService from '../../common/services/InputService';
import State from '../../common/State';
import Status from '../../common/status/Status';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import {
    HassDeviceCapability,
    HassDeviceTrigger,
} from '../../types/home-assistant';
import {
    BaseNode,
    BaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import { DeviceType } from './const';
import DeviceActionController from './DeviceActionController';
import DeviceIntegration from './DeviceIntegration';
import DeviceTriggerController from './DeviceTriggerController';

export interface DeviceNodeProperties extends BaseNodeProperties {
    deviceType: DeviceType;
    device: string;
    event?: HassDeviceTrigger;
    capabilities?: HassDeviceCapability[];
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface DeviceNode extends BaseNode {
    config: DeviceNodeProperties;
}

export default function neviceNode(
    this: DeviceNode,
    config: DeviceNodeProperties,
) {
    createNode(this, config);

    this.config = migrate(config);
    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);

    const controllerDeps = createControllerDependencies(this, homeAssistant);

    let controller: DeviceActionController | DeviceTriggerController;
    switch (this.config.deviceType) {
        case DeviceType.Action: {
            const status = new Status({
                config: serverConfigNode.config,
                node: this,
            });

            const inputService = new InputService<DeviceNodeProperties>({
                nodeConfig: this.config,
            });

            controller = new DeviceActionController({
                inputService,
                node: this,
                status,
                ...controllerDeps,
            });

            break;
        }
        case DeviceType.Trigger: {
            const exposedNode = new ExposedNode({
                node: this,
                homeAssistant,
                serverConfigNode,
                statusDifferences: { showsSwitchRegistration: true },
            });
            const nodeEvents = new Events({ node: this, emitter: this });
            const integration = new DeviceIntegration({
                node: this,
                clientEvents: exposedNode.clientEvents,
                homeAssistant,
                state: new State(this),
            });
            integration.setStatus(exposedNode.status);

            controller = new DeviceTriggerController({
                exposedNode,
                node: this,
                ...controllerDeps,
            });

            nodeEvents.addListener(
                IntegrationEvent.Trigger,
                controller.onTrigger.bind(controller),
            );

            integration.init();
            break;
        }
        default:
            throw new ConfigError([
                'ha-device.error.invalid_device_type',
                { type: this.config.deviceType },
            ]);
    }
}
