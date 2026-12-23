import Joi from 'joi';

import { ValueIntegrationMode } from '../../const';
import {
    BaseNode,
    EntityBaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import InputEntityIntegration from '../integration/InputEntityIntegration';
import { NodeInputs } from '../services/InputService';

export interface ValueEntityNodeProperties extends EntityBaseNodeProperties {
    mode: ValueIntegrationMode;
    value: string;
    valueType: string;
    available: string;
    availableType: string;
    outputProperties: OutputProperty[];
    exposeAsEntityConfig: string;
}

export interface ValueEntityNode extends BaseNode {
    config: ValueEntityNodeProperties;
}

export type EntityValue = string | number;

/**
 * What a value entity node type supplies to the value entity module: the
 * state value only. The module owns Get, Set, Listen and the connected and
 * integration loaded check.
 */
export interface ValueRule<V extends EntityValue = EntityValue> {
    /** Maps `msg` props and config props onto the node's inputs */
    inputs: NodeInputs;
    /** Allowed typed-input types differ per node */
    inputSchema: Joi.ObjectSchema;
    /** Locale key for the node's "mode not supported" error */
    modeNotSupportedKey: string;
    /**
     * Validate and normalise a value from the input. Throw an `InputError`
     * with the rule's own locale key when the value is invalid. Entity config
     * limits (min, max, options, pattern) are read from `integration`.
     * `value` is never `undefined`: that sends Available only.
     */
    normalise(value: unknown, integration: InputEntityIntegration): V;
}
