import { Node } from 'node-red';
import selectn from 'selectn';

import { TypedInputTypes } from '../../const';
import { RED } from '../../globals';
import {
    andThen,
    isPromise,
    mapInOrder,
    MaybeAsync,
} from '../../helpers/maybeAsync';
import { isNullCheck } from '../../helpers/migrate';
import { isHaBoolean, parseValueToBoolean } from '../../helpers/utils';
import { DeepReadonly, HassEntity } from '../../types/home-assistant';
import { NodeMessage } from '../../types/nodes';
import JSONataService from '../services/JSONataService';
import TypedInputService from '../services/TypedInputService';
import { LookedUpText, operators } from './operators';
import { Registry, testRegistryCondition } from './testRegistryCondition';
import {
    Comparison,
    Condition,
    ConditionGroup,
    ConditionValue,
    LeafCondition,
} from './types';

export interface ConditionContext {
    node: Node;
    /** The triggering entity's new state. */
    entity?: DeepReadonly<HassEntity> | null;
    /** The triggering entity's old state. */
    prevEntity?: DeepReadonly<HassEntity> | null;
    /** The input message, on a node that has one. */
    message?: NodeMessage;
    getState: (entityId: string) => DeepReadonly<HassEntity> | undefined;
    haBooleans: string[];
    jsonataService: JSONataService;
    typedInputService: TypedInputService;
    /** For registry conditions, which only get entities has. */
    registry?: Registry;
    /** Stops evaluating a group once its result is known. */
    shortCircuit?: boolean;
}

const PLAIN_PATH = /^\w+(\.\w+)*$/;

/** `selectn`, without the cost of parsing a plain path for every entity. */
function selectProperty(path: string, subject: unknown) {
    // selectn takes the parts of a path too, which its types leave out
    return selectn(
        // A rule from msg.payload.rules can leave its property out
        (typeof path === 'string' && PLAIN_PATH.test(path)
            ? path.split('.')
            : path) as string,
        subject,
    );
}

const warnedNodes = new WeakSet<Node>();

/**
 * Decides whether a condition tree passes. Rejects on a JSONata, regex or
 * context-store error, which is not the same as failing.
 */
export async function evaluateConditions(
    root: ConditionGroup | undefined,
    ctx: ConditionContext,
): Promise<boolean> {
    return evaluateConditionsMaybeAsync(root, ctx);
}

/**
 * `evaluateConditions`, with a promise only where a value is asynchronous.
 * Without one, an error is thrown instead of rejected.
 */
export function evaluateConditionsMaybeAsync(
    root: ConditionGroup | undefined,
    ctx: ConditionContext,
): MaybeAsync<boolean> {
    if (!root) return true;

    return andThen(evaluate(root, ctx), (passed) => passed ?? true);
}

/** `undefined` means the condition is absent and its parent skips it. */
function evaluate(
    condition: Condition,
    ctx: ConditionContext,
): MaybeAsync<boolean | undefined> {
    if (condition.enabled === false) return undefined;

    switch (condition.condition) {
        case 'and':
        case 'or':
        case 'not':
            return evaluateGroup(condition, ctx);
        default:
            return evaluateLeaf(condition, ctx);
    }
}

function evaluateGroup(
    group: ConditionGroup,
    ctx: ConditionContext,
): MaybeAsync<boolean | undefined> {
    if (ctx.shortCircuit) return evaluateUntilKnown(group, ctx);

    // Every child is evaluated, so an error in any leaf surfaces
    const children = mapInOrder(group.conditions, (child) =>
        evaluate(child, ctx),
    );

    return andThen(children, (all) => {
        const results = all.filter((result) => result !== undefined);
        if (results.length === 0) return undefined;

        switch (group.condition) {
            case 'and':
                return results.every(Boolean);
            case 'or':
                return results.some(Boolean);
            case 'not':
                return !results.some(Boolean);
        }
    });
}

/**
 * `evaluateGroup`, up to the first child that settles the result: a failure
 * for `and`, a pass for `or` and `not`.
 */
function evaluateUntilKnown(
    group: ConditionGroup,
    ctx: ConditionContext,
    from = 0,
    present = false,
): MaybeAsync<boolean | undefined> {
    const settling = group.condition !== 'and';
    const settled = group.condition === 'or';

    for (let i = from; i < group.conditions.length; i++) {
        const result = evaluate(group.conditions[i], ctx);
        if (isPromise<boolean | undefined>(result)) {
            return result.then((value) =>
                value === settling
                    ? settled
                    : evaluateUntilKnown(
                          group,
                          ctx,
                          i + 1,
                          present || value !== undefined,
                      ),
            );
        }
        if (result === settling) return settled;
        present ||= result !== undefined;
    }

    return present ? !settled : undefined;
}

function evaluateLeaf(
    leaf: LeafCondition,
    ctx: ConditionContext,
): MaybeAsync<boolean | undefined> {
    switch (leaf.condition) {
        case 'trigger_entity': {
            const subject = leaf.state === 'old' ? ctx.prevEntity : ctx.entity;
            return compare(leaf, selectProperty(leaf.property, subject), ctx);
        }
        case 'entity': {
            const subject = ctx.getState(leaf.entity);
            if (!subject) {
                warnMissingEntity(leaf.entity, ctx.node);
                return false;
            }
            return compare(leaf, selectProperty(leaf.property, subject), ctx);
        }
        case 'context': {
            const actual = resolveValue(leaf.property, leaf.propertyType, ctx);
            return andThen(actual, (value) => compare(leaf, value, ctx));
        }
        case 'device':
        case 'area':
        case 'floor':
        case 'label':
            return testRegistryCondition(leaf, ctx);
        case 'jsonata': {
            if (!leaf.expression.trim()) return undefined;
            return ctx.jsonataService
                .evaluate(leaf.expression, {
                    entity: ctx.entity,
                    message: ctx.message,
                    prevEntity: ctx.prevEntity,
                })
                .then((result) => result === true);
        }
    }
}

function warnMissingEntity(entityId: string, node: Node) {
    if (warnedNodes.has(node)) return;
    warnedNodes.add(node);
    node.warn(
        RED._('home-assistant.error.condition_entity_not_found', {
            entity_id: entityId,
        }),
    );
}

function compare(
    { operator, values, cast }: Comparison,
    actual: unknown,
    ctx: ConditionContext,
): MaybeAsync<boolean> {
    // A missing subject fails whatever the operator
    if (actual === undefined) return false;

    const resolved = mapInOrder(values, ({ value, valueType }) => {
        const isLookup = !['str', 'num', 'bool', 're'].includes(valueType);

        // A group's ID is looked up as the in group rule did, which reports
        // an unset `msg` parent
        if (operator === 'in_group') {
            return andThen(lookUpValue(value, valueType, ctx), (groupId) =>
                groupMembers(groupId, ctx),
            );
        }

        return andThen(resolveValue(value, valueType, ctx), (expected) => {
            return isLookup &&
                typeof expected === 'string' &&
                (operator === 'in' || operator === 'not_in')
                ? new LookedUpText(expected)
                : expected;
        });
    });

    return andThen(resolved, (expected) =>
        operators[operator](
            // A cast would turn `null` into a value
            isNullCheck(operator)
                ? actual
                : applyCast(actual, cast, ctx.haBooleans),
            expected,
            ctx.haBooleans,
        ),
    );
}

function groupMembers(groupId: unknown, ctx: ConditionContext): unknown {
    return selectn('attributes.entity_id', ctx.getState(groupId as string));
}

function applyCast(
    actual: unknown,
    cast: Comparison['cast'],
    haBooleans: string[],
): unknown {
    switch (cast) {
        case 'number':
            return Number(actual);
        case 'boolean':
            return parseValueToBoolean(actual);
        case 'ha_boolean':
            return isHaBoolean(actual, haBooleans);
        case 'string':
            return String(actual);
        default:
            return actual;
    }
}

function resolveValue(
    value: string,
    valueType: ConditionValue['valueType'],
    ctx: ConditionContext,
): unknown {
    try {
        return lookUpValue(value, valueType, ctx);
    } catch (err) {
        // Node-RED throws when a parent of a `msg` property isn't set
        if (valueType === 'msg' && err instanceof TypeError) return undefined;
        throw err;
    }
}

/** `resolveValue`, with the error of an unset `msg` parent. */
function lookUpValue(
    value: string,
    valueType: ConditionValue['valueType'],
    ctx: ConditionContext,
): unknown {
    // Here `entity`/`prevEntity` are a path into the state, not the whole object
    if (valueType === 'entity') return selectn(value, ctx.entity);
    if (valueType === 'prevEntity') return selectn(value, ctx.prevEntity);

    return ctx.typedInputService.resolve(value, valueType as TypedInputTypes, {
        entity: ctx.entity,
        message: ctx.message,
        prevEntity: ctx.prevEntity,
    });
}
