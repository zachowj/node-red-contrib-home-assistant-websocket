import ClientEvents from '../../common/events/ClientEvents';
import BidirectionalEntityIntegration from '../../common/integration/BidirectionalEntityIntegration';
import EntityIntegration from '../../common/integration/EntityIntegration';
import { keepRuntimeConfig } from '../../common/integration/helpers';
import InputEntityIntegration from '../../common/integration/InputEntityIntegration';
import SensorEntityIntegration from '../../common/integration/SensorEntityIntegration';
import State from '../../common/State';
import { EntityType } from '../../const';
import { HassExposedConfig } from '../../editor/types';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getNode, getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import { BaseNode, BaseNodeProperties } from '../../types/nodes';
import { DeviceConfigNode } from '../device-config/index';

export interface EntityConfigNodeProperties extends BaseNodeProperties {
    entityType: EntityType;
    server: string;
    deviceConfig: string;
    resend: boolean;
    persistConfig: boolean;
    haConfig: HassExposedConfig[];
}

export interface EntityConfigNode extends BaseNode {
    config: EntityConfigNodeProperties;
    enableInput: boolean;
    integration: EntityIntegration;
    state: State;
}

export default function entityConfigNode(
    this: EntityConfigNode,
    config: EntityConfigNodeProperties,
) {
    createNode(this, config);

    this.config = migrate(config);

    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const clientEvents = new ClientEvents({
        node: this,
        emitter: homeAssistant.eventBus,
    });
    const deviceConfigNode = getNode<DeviceConfigNode>(
        this.config.deviceConfig,
    );
    this.state = new State(this, {
        restoreRuntimeConfig: this.config.persistConfig
            ? (stored) => keepRuntimeConfig(stored, this.config.haConfig)
            : undefined,
    });

    const props = {
        clientEvents,
        deviceConfigNode,
        entityConfigNode: this,
        homeAssistant,
        state: this.state,
    };

    switch (this.config.entityType) {
        case EntityType.BinarySensor:
        case EntityType.Sensor: {
            this.integration = new SensorEntityIntegration(props);
            break;
        }
        case EntityType.Button:
        case EntityType.Switch: {
            this.integration = new BidirectionalEntityIntegration(props);
            break;
        }
        case EntityType.Number:
        case EntityType.Select:
        case EntityType.Text:
        case EntityType.Time: {
            this.integration = new InputEntityIntegration(props);
            break;
        }
        default:
            throw new Error(`Unknown entity type: ${this.config.entityType}`);
    }
    this.integration.init();
}
