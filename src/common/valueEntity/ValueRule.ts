import Joi from 'joi';

import { ValueIntegrationMode } from '../../const';
import {
    BaseNode,
    EntityBaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import EntityIntegration from '../integration/EntityIntegration';
import InputEntityIntegration from '../integration/InputEntityIntegration';
import Integration from '../integration/Integration';
import { NodeInputs } from '../services/InputService';

/** The config the value entity module reads, whatever a node's Set needs */
export interface ValueEntityModuleProperties extends EntityBaseNodeProperties {
    mode: ValueIntegrationMode;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface ValueEntityModuleNode extends BaseNode {
    config: ValueEntityModuleProperties;
}

export interface ValueEntityNodeProperties extends ValueEntityModuleProperties {
    value: string;
    valueType: string;
    available: string;
    availableType: string;
}

export interface ValueEntityNode extends BaseNode {
    config: ValueEntityNodeProperties;
}

/** A state, `null` being Home Assistant's "unknown" */
export type EntityValue = string | number | boolean | null;

/** A value of an entity: a state, and attributes for those that have them */
export interface StoredValue {
    state?: EntityValue;
    attributes?: Record<string, unknown>;
}

/** The arguments of `IntegrationEvent.ValueChange`, which Listen nodes get */
export type ValueChange = [
    value: EntityValue | undefined,
    previousValue?: EntityValue,
    attributes?: Record<string, unknown>,
];

/** What the value entity module uses of an integration, for Get and Listen */
export type ValueEntityIntegration = Integration &
    Pick<EntityIntegration, 'getEntityConfigNode' | 'setStatus'>;

/**
 * What a value rule's Set uses of an integration. `InputEntityIntegration`
 * fits; so can any other integration that sends a value and Available.
 */
export type ValueIntegration = ValueEntityIntegration &
    Pick<EntityIntegration, 'getEntityHomeAssistantConfigValue'> &
    Pick<InputEntityIntegration, 'updateAvailable' | 'updateValue'>;

/**
 * What a node type supplies to the value rule Set (`RuleValueController`): the
 * state value only, which that Set checks and sends.
 */
export interface ValueRule<V extends string | number = string | number> {
    /** Maps `msg` props and config props onto the node's inputs */
    inputs: NodeInputs;
    /** Allowed typed-input types differ per node */
    inputSchema: Joi.ObjectSchema;
    /** Locale key for the node's "mode not supported" error */
    modeNotSupportedKey: string;
    /**
     * Validate and normalize a value from the input. Throw an `InputError`
     * with the rule's own locale key when the value is invalid. Entity config
     * limits (min, max, options, pattern) are read from `integration`.
     * `value` is never `undefined`: that sends Available only.
     */
    normalize(value: unknown, integration: ValueIntegration): V;
}
