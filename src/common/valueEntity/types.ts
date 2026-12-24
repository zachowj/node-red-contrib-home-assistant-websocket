import { ValueIntegrationMode } from '../../const';
import {
    BaseNode,
    EntityBaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import EntityIntegration from '../integration/EntityIntegration';
import Integration from '../integration/Integration';
import { LastPayloadData } from '../services/StorageService/types';

/** The config the value entity module reads, whatever a node's Set needs */
export interface ValueEntityNodeProperties extends EntityBaseNodeProperties {
    mode: ValueIntegrationMode;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface ValueEntityNode extends BaseNode {
    config: ValueEntityNodeProperties;
}

/** A value of an entity: a state, and attributes for those that have them */
export type StoredValue = Pick<LastPayloadData, 'state' | 'attributes'>;

/** A state, `null` being Home Assistant's "unknown" */
export type EntityValue = Exclude<StoredValue['state'], undefined>;

/** The arguments of `IntegrationEvent.ValueChange`, which Listen nodes get */
export type ValueChange = [
    value: EntityValue | undefined,
    previousValue?: EntityValue,
    attributes?: Record<string, unknown>,
];

/** What the value entity module uses of an integration, for Get and Listen */
export type ValueEntityIntegration = Integration &
    Pick<EntityIntegration, 'getEntityConfigNode' | 'setStatus'>;
