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
    | 'starts_with'
    | 'ends_with'
    | 'regex'
    | 'between'
    | 'is_true'
    | 'is_false'
    /** Only get entities offers it, for the entity being tested. */
    | 'in_group';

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
    | JsonataCondition;

export type Condition = ConditionGroup | LeafCondition;
