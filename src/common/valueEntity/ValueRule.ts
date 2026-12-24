import Joi from 'joi';

import { BaseNode } from '../../types/nodes';
import EntityIntegration from '../integration/EntityIntegration';
import InputEntityIntegration from '../integration/InputEntityIntegration';
import { NodeInputs } from '../services/InputService';
import { ValueEntityIntegration, ValueEntityNodeProperties } from './types';

export interface RuleValueNodeProperties extends ValueEntityNodeProperties {
    value: string;
    valueType: string;
    available: string;
    availableType: string;
}

export interface RuleValueNode extends BaseNode {
    config: RuleValueNodeProperties;
}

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
