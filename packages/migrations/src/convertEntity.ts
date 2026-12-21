import { NodeType } from './const';
import { migrate } from './migrate';
import type { FlowNode } from './upgradeFlow';

// Editor properties every flow node can have. `d` is disabled, `l` show label.
const editorProperties = [
    'name',
    'x',
    'y',
    'z',
    'g',
    'd',
    'l',
    'icon',
    'info',
    'wires',
];

const sensorTypes: Record<string, NodeType> = {
    sensor: NodeType.Sensor,
    binary_sensor: NodeType.BinarySensor,
};

const outputProperty = (
    property: string,
    propertyType: string,
    value: string,
    valueType: string,
) => ({ property, propertyType, value, valueType });

function sensorProperties(entity: FlowNode) {
    return {
        version: 1,
        outputs: 1,
        state: entity.state ?? 'payload',
        stateType: entity.stateType ?? 'msg',
        available: 'true',
        availableType: 'bool',
        attributes: entity.attributes ?? [],
        // As `ha-entity` behaved, not the default of a new node
        inputOverride: entity.inputOverride ?? 'allow',
        outputProperties:
            entity.outputLocationType === 'none'
                ? []
                : [
                      // `ha-entity` wrote to `msg.payload` when these were unset
                      outputProperty(
                          entity.outputLocation || 'payload',
                          entity.outputLocationType || 'msg',
                          '',
                          'data',
                      ),
                  ],
    };
}

function switchProperties(entity: FlowNode) {
    const { outputPayload, outputPayloadType } = entity;

    return {
        version: 0,
        outputs: 2,
        outputOnStateChange: entity.outputOnStateChange ?? false,
        enableInput: true,
        outputProperties:
            !outputPayloadType || outputPayloadType === 'none'
                ? []
                : [
                      outputProperty(
                          'payload',
                          'msg',
                          outputPayload,
                          outputPayloadType,
                      ),
                  ],
    };
}

// The entity config of `node`, under the id Home Assistant knows its entity by
function createEntityConfig(
    node: FlowNode,
    name: string,
    properties: { entityType: string; haConfig: unknown; resend: boolean },
): FlowNode {
    return migrate({
        id: node.id,
        type: NodeType.EntityConfig,
        // The version this shape was written for, so that later migrations run
        version: 7,
        server: node.server,
        deviceConfig: '',
        name,
        ...properties,
        persistConfig: false,
    });
}

/**
 * Replaces a migrated `ha-entity` node with a sensor, binary sensor or switch
 * node. The entity config takes the old id, by which Home Assistant knows the
 * entity, so the node needs a new one.
 */
export function convertEntity(entity: FlowNode, newId: string) {
    const { entityType } = entity;
    const sensorType = sensorTypes[entityType];
    if (!sensorType && entityType !== 'switch') {
        throw new Error(`Unsupported entity type: ${entityType}`);
    }

    const node: FlowNode = {
        id: newId,
        type: sensorType ?? NodeType.Switch,
        entityConfig: entity.id,
        inputs: 1,
        ...(sensorType ? sensorProperties(entity) : switchProperties(entity)),
    };
    for (const key of editorProperties) {
        if (entity[key] !== undefined) node[key] = entity[key];
    }

    const entityConfig = createEntityConfig(
        entity,
        `${entityType.replace('_', ' ')} config for ${
            entity.name || entity.id
        }`,
        {
            entityType,
            haConfig: entity.config ?? [],
            resend: entity.resend ?? false,
        },
    );

    return { node: migrate(node), entityConfig };
}

/**
 * Gives a migrated event node the entity config that now exposes it to Home
 * Assistant, as a switch. As with `ha-entity`, the config takes the old id.
 * `haConfig` comes from the node before migration, which deletes it.
 */
export function convertExposedNode(
    eventNode: FlowNode,
    newId: string,
    haConfig: unknown,
) {
    const node: FlowNode = {
        ...eventNode,
        id: newId,
        exposeAsEntityConfig: eventNode.id,
    };
    const entityConfig = createEntityConfig(
        eventNode,
        `exposed as for ${eventNode.name || eventNode.id}`,
        { entityType: 'switch', haConfig: haConfig ?? [], resend: false },
    );

    return { node, entityConfig };
}
