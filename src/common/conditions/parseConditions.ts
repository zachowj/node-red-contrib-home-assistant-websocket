import {
    conditionValueTypes,
    registryComparators,
    registryProperties,
    registryValueCount,
} from '../../helpers/migrate';
import InputError from '../errors/InputError';
import { operators } from './operators';
import type {
    ConditionGroup,
    Operator,
    RegistryOperator,
    RegistryType,
} from './types';

const VALUE_TYPES: readonly string[] = conditionValueTypes;
const CASTS = ['string', 'number', 'boolean', 'ha_boolean'];
const CONTEXTS = ['msg', 'flow', 'global'];
const GROUPS = ['and', 'or', 'not'];
const LEAVES = ['trigger_entity', 'entity', 'context', 'jsonata'];

/** Throws on a JSONata expression that doesn't compile. */
export type CompileExpression = (expression: string) => void;

export interface ParseOptions {
    /**
     * Allows what only get entities has: `in_group` on the entity being
     * tested, and the registry conditions. It has no context conditions.
     */
    forGetEntities?: boolean;
}

interface Checks extends ParseOptions {
    compile: CompileExpression;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const has = (record: object, key: unknown): key is string =>
    typeof key === 'string' &&
    Object.prototype.hasOwnProperty.call(record, key);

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
        case 'is_null':
        case 'is_not_null':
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
    checks: Checks,
): string | undefined {
    if (!isObject(condition)) return path;

    const type = condition.condition as string;
    const isRegistry = checks.forGetEntities && has(registryProperties, type);
    const isLeaf =
        LEAVES.includes(type) && !(checks.forGetEntities && type === 'context');
    if (!GROUPS.includes(type) && !isLeaf && !isRegistry) {
        return `${path}.condition`;
    }
    // A disabled condition is never read, so it may be incomplete
    if (condition.enabled === false) return;

    if (GROUPS.includes(type)) {
        const { conditions } = condition;
        if (!Array.isArray(conditions)) return `${path}.conditions`;
        return findListProblem(conditions, `${path}.conditions`, checks);
    }

    if (isRegistry) {
        return findRegistryProblem(condition, path, checks);
    }

    if (type === 'jsonata') {
        const { expression } = condition;
        return isFilled(expression) &&
            compiles(() => checks.compile(expression))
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

    return findComparisonProblem(condition, path, checks);
}

function findListProblem(
    conditions: unknown[],
    path: string,
    checks: Checks,
): string | undefined {
    for (const [index, condition] of conditions.entries()) {
        const problem = findProblem(condition, `${path}[${index}]`, checks);
        if (problem) return problem;
    }
}

function findRegistryProblem(
    { condition, property, operator, values, cast }: Record<string, unknown>,
    path: string,
    checks: Checks,
): string | undefined {
    const properties = registryProperties[condition as RegistryType];
    if (!properties.includes(property as string)) return `${path}.property`;
    if (!has(registryComparators, operator)) return `${path}.operator`;
    if (cast !== undefined) return `${path}.cast`;

    const min = registryValueCount(operator as RegistryOperator);
    // A list that needs no values can be left out
    return min === 0 && values === undefined
        ? undefined
        : findValuesProblem(values, min, path, checks);
}

function findComparisonProblem(
    { condition, operator, values, cast }: Record<string, unknown>,
    path: string,
    checks: Checks,
): string | undefined {
    if (
        !has(operators, operator) ||
        // Only for converted rules
        operator === 'is_set' ||
        (operator === 'in_group' &&
            !(checks.forGetEntities && condition === 'trigger_entity'))
    ) {
        return `${path}.operator`;
    }
    if (cast !== undefined && !CASTS.includes(cast as string)) {
        return `${path}.cast`;
    }
    const [min] = valueCounts(operator as Operator);
    return findValuesProblem(values, min, path, checks, operator === 'regex');
}

function findValuesProblem(
    values: unknown,
    min: number,
    path: string,
    checks: Checks,
    isRegex = false,
): string | undefined {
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
            (valueType === 'jsonata' &&
                !compiles(() => checks.compile(value))) ||
            (isRegex &&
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
    options: ParseOptions = {},
): ConditionGroup {
    const path = 'msg.payload.conditions';
    const checks = { ...options, compile };
    const problem = Array.isArray(value)
        ? findListProblem(value, path, checks)
        : findProblem(value, path, checks);

    if (problem) {
        throw new InputError(
            ['home-assistant.error.invalid_conditions', { path: problem }],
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
