import { EntityStateCastType, TypedInputTypes } from '../../const';

export type Operator =
    | 'is'
    | 'is_not'
    | 'gt'
    | 'gte'
    | 'lt'
    | 'lte'
    | 'in'
    | 'not_in'
    | 'contains'
    | 'does_not_contain'
    | 'starts_with'
    | 'ends_with'
    | 'regex'
    | 'between'
    | 'is_true'
    | 'is_false'
    | 'is_null'
    | 'is_not_null'
    /** Only get entities offers it, for the entity being tested. */
    | 'in_group'
    /**
     * Passes a value that is truthy. No editor offers it and a message can't
     * send it: only get entities' rules convert to it.
     */
    | 'is_set';

export interface ConditionValue {
    value: string;
    valueType: `${TypedInputTypes}`;
}

interface Enableable {
    /** absent = true */
    enabled?: boolean;
}

export interface Comparison extends Enableable {
    operator: Operator;
    values: ConditionValue[];
    /** Applies to the actual value only; absent = raw. */
    cast?: `${EntityStateCastType}`;
}

export interface TriggerEntityCondition extends Comparison {
    condition: 'trigger_entity';
    state: 'new' | 'old';
    property: string;
}

export interface EntityCondition extends Comparison {
    condition: 'entity';
    entity: string;
    property: string;
}

export interface ContextCondition extends Comparison {
    condition: 'context';
    property: string;
    propertyType: 'msg' | 'flow' | 'global';
}

export interface JsonataCondition extends Enableable {
    condition: 'jsonata';
    expression: string;
}

/** What a registry condition reads of the entity being tested. */
export type RegistryType = 'device' | 'area' | 'floor' | 'label';

/**
 * A registry condition compares as get entities' registry rules did, so these
 * aren't `Operator`s: `in` splits one value on commas, never matches part of a
 * text, and passes a list when one of its items matches.
 */
export type RegistryOperator =
    | 'is'
    | 'is_not'
    | 'contains'
    | 'does_not_contain'
    | 'in'
    | 'not_in'
    | 'starts_with'
    | 'gt'
    | 'gte'
    | 'lt'
    | 'lte'
    | 'is_null'
    | 'is_not_null';

/** Only get entities offers it. */
export interface RegistryCondition extends Enableable {
    condition: RegistryType;
    property: string;
    operator: RegistryOperator;
    /** One value, which `is_null` and `is_not_null` can leave out. */
    values?: ConditionValue[];
}

export interface ConditionGroup extends Enableable {
    condition: 'and' | 'or' | 'not';
    // The tree is recursive: one of the two types has to come first
    // eslint-disable-next-line no-use-before-define
    conditions: Condition[];
}

export type LeafCondition =
    | TriggerEntityCondition
    | EntityCondition
    | ContextCondition
    | JsonataCondition
    | RegistryCondition;

export type Condition = ConditionGroup | LeafCondition;
