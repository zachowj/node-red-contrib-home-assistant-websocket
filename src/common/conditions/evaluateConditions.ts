import { Node } from 'node-red';
import selectn from 'selectn';

import { TypedInputTypes } from '../../const';
import { RED } from '../../globals';
import { isHaBoolean, parseValueToBoolean } from '../../helpers/utils';
import { DeepReadonly, HassEntity } from '../../types/home-assistant';
import { NodeMessage } from '../../types/nodes';
import JSONataService from '../services/JSONataService';
import TypedInputService from '../services/TypedInputService';
import { LookedUpText, operators } from './operators';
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
    if (!root) return true;

    return (await evaluate(root, ctx)) ?? true;
}

/** `undefined` means the condition is absent and its parent skips it. */
async function evaluate(
    condition: Condition,
    ctx: ConditionContext,
): Promise<boolean | undefined> {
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

async function evaluateGroup(
    group: ConditionGroup,
    ctx: ConditionContext,
): Promise<boolean | undefined> {
    const results: boolean[] = [];
    // Every child is evaluated, so an error in any leaf surfaces
    for (const child of group.conditions) {
        const result = await evaluate(child, ctx);
        if (result !== undefined) results.push(result);
    }
    if (results.length === 0) return undefined;

    switch (group.condition) {
        case 'and':
            return results.every(Boolean);
        case 'or':
            return results.some(Boolean);
        case 'not':
            return !results.some(Boolean);
    }
}

async function evaluateLeaf(
    leaf: LeafCondition,
    ctx: ConditionContext,
): Promise<boolean | undefined> {
    switch (leaf.condition) {
        case 'trigger_entity': {
            const subject = leaf.state === 'old' ? ctx.prevEntity : ctx.entity;
            return compare(leaf, selectn(leaf.property, subject), ctx);
        }
        case 'entity': {
            const subject = ctx.getState(leaf.entity);
            if (!subject) {
                warnMissingEntity(leaf.entity, ctx.node);
                return false;
            }
            return compare(leaf, selectn(leaf.property, subject), ctx);
        }
        case 'context': {
            const actual = await resolveValue(
                leaf.property,
                leaf.propertyType,
                ctx,
            );
            return compare(leaf, actual, ctx);
        }
        case 'jsonata': {
            if (!leaf.expression.trim()) return undefined;
            const result = await ctx.jsonataService.evaluate(leaf.expression, {
                entity: ctx.entity,
                message: ctx.message,
                prevEntity: ctx.prevEntity,
            });
            return result === true;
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

async function compare(
    { operator, values, cast }: Comparison,
    actual: unknown,
    ctx: ConditionContext,
): Promise<boolean> {
    // A missing subject fails whatever the operator
    if (actual === undefined) return false;

    const expected = [];
    for (const { value, valueType } of values) {
        const resolved = await resolveValue(value, valueType, ctx);
        const isLookup = !['str', 'num', 'bool', 're'].includes(valueType);
        expected.push(
            isLookup &&
                typeof resolved === 'string' &&
                (operator === 'in' || operator === 'not_in')
                ? new LookedUpText(resolved)
                : resolved,
        );
    }

    return operators[operator](
        applyCast(actual, cast, ctx.haBooleans),
        expected,
        ctx.haBooleans,
    );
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

async function resolveValue(
    value: string,
    valueType: ConditionValue['valueType'],
    ctx: ConditionContext,
): Promise<unknown> {
    // Here `entity`/`prevEntity` are a path into the state, not the whole object
    if (valueType === 'entity') return selectn(value, ctx.entity);
    if (valueType === 'prevEntity') return selectn(value, ctx.prevEntity);

    try {
        return await ctx.typedInputService.getValue(
            value,
            valueType as TypedInputTypes,
            {
                entity: ctx.entity,
                message: ctx.message,
                prevEntity: ctx.prevEntity,
            },
        );
    } catch (err) {
        // Node-RED throws when a parent of a `msg` property isn't set
        if (valueType === 'msg' && err instanceof TypeError) return undefined;
        throw err;
    }
}
