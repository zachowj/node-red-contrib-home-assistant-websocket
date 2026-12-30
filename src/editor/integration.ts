import { EntityType, NO_VERSION, NodeType } from '../const';
import * as haData from './data';

interface IntegrationNode {
    /**
     * Set for an entity node, which gets its server from its entity config:
     * that config's type.
     */
    entityType?: EntityType;
}

/**
 * The nodes that can't work without the Node-RED Companion integration. The
 * others only need it to be exposed to Home Assistant.
 */
export const integrationNodes: Partial<Record<NodeType, IntegrationNode>> = {
    [NodeType.BinarySensor]: { entityType: EntityType.BinarySensor },
    [NodeType.Button]: { entityType: EntityType.Button },
    [NodeType.Device]: {},
    [NodeType.Number]: { entityType: EntityType.Number },
    [NodeType.Select]: { entityType: EntityType.Select },
    [NodeType.Sentence]: {},
    [NodeType.Sensor]: { entityType: EntityType.Sensor },
    [NodeType.Switch]: { entityType: EntityType.Switch },
    [NodeType.Text]: { entityType: EntityType.Text },
    [NodeType.TimeEntity]: { entityType: EntityType.Time },
    [NodeType.Webhook]: {},
};

export function updateIntegration(
    topic: string,
    msg: { version?: string },
): void {
    const serverId = topic.split('/')[2];
    haData.setIntegrationVersion(
        serverId,
        msg.version === NO_VERSION ? undefined : msg.version,
    );
}
