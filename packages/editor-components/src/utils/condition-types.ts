/**
 * The schema of the condition leaves `ha-ws-conditions-editor` edits: the
 * built-in types, the operators, and the shape check of a stored tree.
 */
import {
    type BaseCondition,
    type ConditionNode,
    isLogicalCondition,
} from './condition-utils.js';
import { t } from './translate.js';

/**
 * A fixed choice, stored under `key`. With one option there is no control, only
 * the stored value.
 */
export interface SelectFieldDef {
    type: 'select';
    key: 'state';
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

/** The `operator`, its `values` and the `cast` of the actual value. */
export interface ComparisonFieldDef {
    type: 'comparison';
    /** Offers the cast, for a value read from an entity's state. */
    cast?: boolean;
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

/** How many values each operator takes; `'many'` is one or more. */
export const OPERATOR_VALUE_COUNTS = {
    is: 1,
    is_not: 1,
    gt: 1,
    gte: 1,
    lt: 1,
    lte: 1,
    between: 2,
    in: 'many',
    not_in: 'many',
    contains: 1,
    starts_with: 1,
    ends_with: 1,
    regex: 1,
    is_true: 0,
    is_false: 0,
} as const satisfies Record<string, number | 'many'>;

export type Operator = keyof typeof OPERATOR_VALUE_COUNTS;

export const OPERATORS = Object.keys(OPERATOR_VALUE_COUNTS) as Operator[];

/** `Object.hasOwn`, which the editor's `lib` doesn't have. */
function has(object: object, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(object, key);
}

/** `undefined` for an operator we don't know. */
export function operatorValueCount(
    operator: string,
): number | 'many' | undefined {
    return has(OPERATOR_VALUE_COUNTS, operator)
        ? OPERATOR_VALUE_COUNTS[operator as Operator]
        : undefined;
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
                label: t('conditions.field.property'),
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
            { type: 'entity', label: t('conditions.field.entity') },
            {
                type: 'property',
                label: t('conditions.field.property'),
                default: 'state',
            },
            { type: 'comparison', cast: true },
        ],
    }),
    context: () => contextConditionType(),
    jsonata: () => ({
        value: 'jsonata',
        label: t('conditions.type.jsonata'),
        fields: [
            { type: 'expression', label: t('conditions.field.expression') },
        ],
    }),
};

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

function isValidComparison({ operator = '', values }: BaseCondition): boolean {
    const count = operatorValueCount(operator);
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
            return isValidComparison(condition);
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

/**
 * Whether these types and value types offer everything a tree uses: condition
 * types, state choices, Context sources and value types, disabled conditions
 * included. A type with no state choice offers the current state only.
 */
export function isOffered(
    condition: ConditionNode,
    types: readonly ConditionType[],
    valueTypes: readonly string[],
): boolean {
    if (isLogicalCondition(condition)) {
        return condition.conditions.every((child) =>
            isOffered(child, types, valueTypes),
        );
    }
    const type = findType(types, condition.condition);
    if (!type) return false;

    const select = type.fields.find((field) => field.type === 'select');
    const states = select?.options.map((o) => o.value) ?? [CURRENT_STATE];
    const sources = type.fields.find(
        (field) => field.type === 'typed-property',
    )?.types;
    const { state = CURRENT_STATE, propertyType, values = [] } = condition;

    return (
        states.includes(state) &&
        (!sources || !propertyType || sources.includes(propertyType)) &&
        values.every(({ valueType }) => valueTypes.includes(valueType))
    );
}
