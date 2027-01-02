/**
 * The schema of the condition leaves `ha-ws-conditions-editor` edits: the
 * built-in types, the operators, and the shape check of a stored tree.
 */
import {
    conditionValueTypes,
    type Operator as ConditionOperator,
    operatorValueCounts,
    registryComparators,
    registryProperties,
    type RegistryType,
    registryValueCount,
    registryValueTypes,
    replacedOperators,
} from '@ha-websocket/migrations';

import type { TypedInputType } from '../components/NRTypedInput/NRTypedInput.js';
import {
    type BaseCondition,
    type ConditionNode,
    isLogicalCondition,
} from './condition-utils.js';
import { t } from './translate.js';

/**
 * A fixed choice, stored under `key`: a state of the entity, or a property from
 * a fixed list. With one option there is no control, only the stored value.
 */
export interface SelectFieldDef {
    type: 'select';
    key: 'state' | 'property';
    label: string;
    options: { value: string; label: string }[];
    default?: string;
}

/** An entity picker, stored as `entity`. */
export interface EntityFieldDef {
    type: 'entity';
    label: string;
}

/** A free property path with suggestions, stored as `property`. */
export interface PropertyFieldDef {
    type: 'property';
    label: string;
    default?: string;
}

/** A typed input, stored as `property` and `propertyType`. */
export interface TypedPropertyFieldDef {
    type: 'typed-property';
    label: string;
    types: string[];
}

export interface OperatorOption {
    value: string;
    /** Already translated. */
    label: string;
    /** How many values it takes; `'many'` is one or more. */
    values: number | 'many';
    /**
     * A `str` value is picked from the entities that are groups. The other
     * value types stay beside the picker, numbers and booleans aside.
     */
    picker?: 'group';
}

/** The `operator`, its `values` and the `cast` of the actual value. */
export interface ComparisonFieldDef {
    type: 'comparison';
    /** Offers the cast, for a value read from an entity's state. */
    cast?: boolean;
    /** The type's own operators, in place of the built-in ones. */
    operators?: OperatorOption[];
    /** The types its values can have, in place of the editor's. */
    valueTypes?: (string | TypedInputType)[];
    /**
     * The operators this condition isn't offered, each with the one a change
     * of its other fields picks in its place. A stored one stays valid.
     */
    replacedOperators?: (
        condition: BaseCondition,
    ) => Partial<Record<string, string>>;
}

/** A JSONata expression, stored as `expression`. */
export interface ExpressionFieldDef {
    type: 'expression';
    label: string;
}

export type ConditionFieldDef =
    | SelectFieldDef
    | EntityFieldDef
    | PropertyFieldDef
    | TypedPropertyFieldDef
    | ComparisonFieldDef
    | ExpressionFieldDef;

export interface ConditionType {
    value: string;
    /** Already translated. */
    label: string;
    fields: ConditionFieldDef[];
}

/** The casts of the actual value; none is stored as no `cast` at all. */
export const CASTS = ['string', 'number', 'boolean', 'ha_boolean'] as const;

export type BuiltinConditionType = 'entity' | 'context' | 'jsonata';

/** Offered only by get entities, and by no editor. */
type UnofferedOperator = 'in_group' | 'is_set';

export type Operator = Exclude<ConditionOperator, UnofferedOperator>;

/** The built-in operators, in the order they are offered. */
export const OPERATORS = (
    Object.keys(operatorValueCounts) as ConditionOperator[]
).filter(
    (value): value is Operator => value !== 'in_group' && value !== 'is_set',
);

/** `Object.hasOwn`, which the editor's `lib` doesn't have. */
function has(object: object, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(object, key);
}

/** What a comparison offers: its own operators, or the built-in ones. */
export function comparisonOperators({
    operators,
}: Partial<ComparisonFieldDef> = {}): OperatorOption[] {
    return (
        operators ??
        OPERATORS.map((value) => ({
            value,
            label: t(`common.comparator.${value}`),
            values: operatorValueCounts[value],
        }))
    );
}

/** `undefined` for an operator the comparison doesn't offer. */
export function operatorValueCount(
    operator: string,
    field?: ComparisonFieldDef,
): number | 'many' | undefined {
    return comparisonOperators(field).find(({ value }) => value === operator)
        ?.values;
}

/** The built-in Context type, for a node that reads other sources too. */
export function contextConditionType(
    sources: string[] = ['flow', 'global'],
): ConditionType {
    return {
        value: 'context',
        label: t('conditions.type.context'),
        fields: [
            {
                type: 'typed-property',
                label: t('common.property'),
                types: sources,
            },
            { type: 'comparison' },
        ],
    };
}

/** A function, so the labels are in the editor's language when called. */
const BUILTIN_TYPES: Record<BuiltinConditionType, () => ConditionType> = {
    entity: () => ({
        value: 'entity',
        label: t('conditions.type.entity'),
        fields: [
            { type: 'entity', label: t('common.kind.entity') },
            {
                type: 'property',
                label: t('common.property'),
                default: 'state',
            },
            { type: 'comparison', cast: true },
        ],
    }),
    context: () => contextConditionType(),
    jsonata: () => ({
        value: 'jsonata',
        label: t('common.jsonata'),
        fields: [
            { type: 'expression', label: t('conditions.field.expression') },
        ],
    }),
};

/** Gets an `entity` value from the entity being tested, by path. */
const ENTITY_VALUE_TYPE = { value: 'entity', label: 'entity.' };

/** The options of a list of value types. */
const valueTypeOptions = (
    types: readonly string[],
): (string | TypedInputType)[] =>
    types.map((type) => (type === 'entity' ? ENTITY_VALUE_TYPE : type));

/** The value types of get entities' conditions, registry ones aside. */
export const GET_ENTITIES_VALUE_TYPES = valueTypeOptions(conditionValueTypes);

/**
 * A property of the current state of the entity a search is testing. It is
 * stored as the events: state node's triggering entity leaf.
 */
function testedEntityConditionType(): ConditionType {
    return {
        value: 'trigger_entity',
        label: t('conditions.type.tested_entity'),
        fields: [
            // One option, so there is no control: only the stored state
            {
                type: 'select',
                key: 'state',
                label: '',
                options: [{ value: CURRENT_STATE, label: '' }],
            },
            {
                type: 'property',
                label: t('common.property'),
                default: 'state',
            },
            {
                type: 'comparison',
                cast: true,
                operators: [
                    ...comparisonOperators(),
                    {
                        value: 'in_group',
                        label: t('ruleList.operator.inGroup'),
                        values: 1,
                        picker: 'group',
                    },
                ],
            },
        ],
    };
}

/** The Device, Area, Floor and Label types, which compare as registry rules. */
function registryConditionTypes(): ConditionType[] {
    const comparator = (name: string) => () => t(`common.comparator.${name}`);
    const labels: Record<keyof typeof registryComparators, () => string> = {
        is: comparator('is'),
        is_not: comparator('is_not'),
        contains: comparator('contains'),
        does_not_contain: comparator('does_not_contain'),
        in: comparator('in'),
        not_in: comparator('not_in'),
        starts_with: comparator('starts_with'),
        gt: comparator('gt'),
        gte: comparator('gte'),
        lt: comparator('lt'),
        lte: comparator('lte'),
        is_null: comparator('is_null'),
        is_not_null: comparator('is_not_null'),
    };
    const operators = (
        Object.keys(registryComparators) as (keyof typeof registryComparators)[]
    ).map((value) => ({
        value,
        label: labels[value](),
        // `in` and `not_in` split their one value on commas
        values: registryValueCount(value),
    }));

    return (Object.keys(registryProperties) as RegistryType[]).map((type) => ({
        value: type,
        label: t(`common.kind.${type}`),
        fields: [
            {
                type: 'select',
                key: 'property',
                label: t('common.property'),
                options: registryProperties[type].map((value) => ({
                    value,
                    label: value,
                })),
            },
            {
                type: 'comparison',
                operators,
                valueTypes: valueTypeOptions(registryValueTypes),
                replacedOperators: ({ property }) =>
                    replacedOperators(type, property),
            },
        ],
    }));
}

/** The types of get entities' conditions, in the order they are offered. */
export function getEntitiesConditionTypes(): (string | ConditionType)[] {
    return [
        testedEntityConditionType(),
        ...registryConditionTypes(),
        'entity',
        'jsonata',
    ];
}

/** An unknown name gives a type with that name and no fields. */
export function resolveConditionTypes(
    types: readonly (string | ConditionType)[],
): ConditionType[] {
    return types.map((type) => {
        if (typeof type !== 'string') return type;
        return has(BUILTIN_TYPES, type)
            ? BUILTIN_TYPES[type as BuiltinConditionType]()
            : { value: type, label: type, fields: [] };
    });
}

export function findType(
    types: readonly ConditionType[],
    value: string,
): ConditionType | undefined {
    return types.find((type) => type.value === value);
}

function compiles(pattern: string): boolean {
    try {
        return new RegExp(pattern) instanceof RegExp;
    } catch {
        return false;
    }
}

function isValidComparison(
    field: ComparisonFieldDef,
    { operator = '', values }: BaseCondition,
): boolean {
    const count = operatorValueCount(operator, field);
    if (count === undefined) return false;
    // the key itself is required: the evaluator walks it for every operator
    if (!values) return false;
    if (count === 'many' ? values.length === 0 : values.length < count) {
        return false;
    }
    if (operator !== 'regex') return true;
    // Other value types are only known when the flow runs
    const [{ value, valueType }] = values;
    return valueType !== 'str' || (value !== '' && compiles(value));
}

function isValidField(
    field: ConditionFieldDef,
    condition: BaseCondition,
): boolean {
    switch (field.type) {
        case 'select':
            return !!condition[field.key];
        case 'entity':
            return !!condition.entity;
        case 'property':
            return !!condition.property;
        case 'typed-property':
            return !!condition.property && !!condition.propertyType;
        case 'comparison':
            return isValidComparison(field, condition);
        case 'expression':
            return !!condition.expression?.trim();
    }
}

/**
 * Whether a stored tree has the shape its types ask for: required fields, a
 * regex that compiles and a non-empty JSONata expression. It evaluates nothing.
 * What is disabled, or of a type not in `types`, isn't checked.
 */
export function isValidConditions(
    root: ConditionNode,
    types: readonly (string | ConditionType)[],
): boolean {
    const resolved = resolveConditionTypes(types);
    const isValid = (condition: ConditionNode): boolean => {
        if (condition.enabled === false) return true;
        if (isLogicalCondition(condition)) {
            return condition.conditions.every(isValid);
        }
        const type = findType(resolved, condition.condition);
        return (
            type?.fields.every((field) => isValidField(field, condition)) ??
            true
        );
    };
    return isValid(root);
}

/** A leaf with no `state` reads the current one, which is stored as `new`. */
export const CURRENT_STATE = 'new';

const valueTypeName = (type: string | TypedInputType): string =>
    typeof type === 'string' ? type : type.value;

/**
 * Whether these types and value types offer everything a tree uses: condition
 * types, state choices, Context sources, operators and value types, disabled
 * conditions included. A type with no state choice offers the current state
 * only.
 */
export function isOffered(
    condition: ConditionNode,
    types: readonly ConditionType[],
    valueTypes: readonly (string | TypedInputType)[],
): boolean {
    if (isLogicalCondition(condition)) {
        return condition.conditions.every((child) =>
            isOffered(child, types, valueTypes),
        );
    }
    const type = findType(types, condition.condition);
    if (!type) return false;

    const select = type.fields.find(
        (field) => field.type === 'select' && field.key === 'state',
    ) as SelectFieldDef | undefined;
    const states = select?.options.map((o) => o.value) ?? [CURRENT_STATE];
    const sources = type.fields.find(
        (field) => field.type === 'typed-property',
    )?.types;
    const comparison = type.fields.find((field) => field.type === 'comparison');
    const offered = (comparison?.valueTypes ?? valueTypes).map(valueTypeName);
    const {
        state = CURRENT_STATE,
        propertyType,
        operator,
        values = [],
    } = condition;

    return (
        states.includes(state) &&
        (!sources || !propertyType || sources.includes(propertyType)) &&
        (!comparison ||
            !operator ||
            operatorValueCount(operator, comparison) !== undefined) &&
        values.every(({ valueType }) => offered.includes(valueType))
    );
}
