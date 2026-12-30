import { operators } from '../../common/conditions/operators';
import type { ConditionGroup, Operator } from '../../common/conditions/types';
import InputError from '../../common/errors/InputError';

// What the node's editor offers. The format is public, so a value can be added
// here but not removed.
const VALUE_TYPES = [
    'str',
    'num',
    'bool',
    'msg',
    'flow',
    'global',
    'jsonata',
    'entity',
];
const CASTS = ['string', 'number', 'boolean', 'ha_boolean'];
const CONTEXTS = ['msg', 'flow', 'global'];
const GROUPS = ['and', 'or', 'not'];
const LEAVES = ['trigger_entity', 'entity', 'context', 'jsonata'];

/** Throws on a JSONata expression that doesn't compile. */
export type CompileExpression = (expression: string) => void;

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isFilled = (value: unknown): value is string =>
    typeof value === 'string' && value.trim() !== '';

function compiles(compile: () => unknown): boolean {
    try {
        compile();
        return true;
    } catch {
        return false;
    }
}

function valueCounts(operator: Operator): [min: number, max?: number] {
    switch (operator) {
        case 'is_true':
        case 'is_false':
            return [0];
        case 'between':
            return [2];
        default:
            return [1];
    }
}

/** The path of the first thing wrong with a condition, or `undefined`. */
function findProblem(
    condition: unknown,
    path: string,
    compile: CompileExpression,
): string | undefined {
    if (!isObject(condition)) return path;

    const type = condition.condition as string;
    if (!GROUPS.includes(type) && !LEAVES.includes(type)) {
        return `${path}.condition`;
    }
    // A disabled condition is never read, so it may be incomplete
    if (condition.enabled === false) return;

    if (GROUPS.includes(type)) {
        const { conditions } = condition;
        if (!Array.isArray(conditions)) return `${path}.conditions`;
        return findListProblem(conditions, `${path}.conditions`, compile);
    }

    if (type === 'jsonata') {
        const { expression } = condition;
        return isFilled(expression) && compiles(() => compile(expression))
            ? undefined
            : `${path}.expression`;
    }

    if (!isFilled(condition.property)) return `${path}.property`;
    // Only the current state is available to the node
    if (type === 'trigger_entity' && (condition.state ?? 'new') !== 'new') {
        return `${path}.state`;
    }
    if (type === 'entity' && !isFilled(condition.entity)) {
        return `${path}.entity`;
    }
    if (
        type === 'context' &&
        !CONTEXTS.includes(condition.propertyType as string)
    ) {
        return `${path}.propertyType`;
    }

    return findComparisonProblem(condition, path, compile);
}

function findListProblem(
    conditions: unknown[],
    path: string,
    compile: CompileExpression,
): string | undefined {
    for (const [index, condition] of conditions.entries()) {
        const problem = findProblem(condition, `${path}[${index}]`, compile);
        if (problem) return problem;
    }
}

function findComparisonProblem(
    { operator, values, cast }: Record<string, unknown>,
    path: string,
    compile: CompileExpression,
): string | undefined {
    if (
        typeof operator !== 'string' ||
        !Object.prototype.hasOwnProperty.call(operators, operator)
    ) {
        return `${path}.operator`;
    }
    if (cast !== undefined && !CASTS.includes(cast as string)) {
        return `${path}.cast`;
    }
    const [min] = valueCounts(operator as Operator);
    if (!Array.isArray(values) || values.length < min) return `${path}.values`;

    for (const [index, entry] of values.entries()) {
        const at = `${path}.values[${index}]`;
        if (!isObject(entry)) return at;
        const { value, valueType } = entry;
        if (!VALUE_TYPES.includes(valueType as string)) {
            return `${at}.valueType`;
        }
        if (
            typeof value !== 'string' ||
            (valueType === 'jsonata' && !compiles(() => compile(value))) ||
            (operator === 'regex' &&
                valueType === 'str' &&
                (value === '' || !compiles(() => new RegExp(value))))
        ) {
            return `${at}.value`;
        }
    }
}

/**
 * The condition tree of a message's `payload.conditions`: a tree as the node
 * saves it, a single condition, or a list of conditions that must all pass.
 */
export function parseConditions(
    value: unknown,
    compile: CompileExpression,
): ConditionGroup {
    const path = 'msg.payload.conditions';
    const problem = Array.isArray(value)
        ? findListProblem(value, path, compile)
        : findProblem(value, path, compile);

    if (problem) {
        throw new InputError(
            ['ha-wait-until.error.invalid_conditions', { path: problem }],
            'home-assistant.status.error',
        );
    }

    if (Array.isArray(value)) {
        return { condition: 'and', conditions: value };
    }
    const condition = value as ConditionGroup;
    return GROUPS.includes(condition.condition)
        ? condition
        : { condition: 'and', conditions: [condition] };
}
