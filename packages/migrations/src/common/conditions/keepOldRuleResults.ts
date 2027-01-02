// Saved get entities rules that conditions would test otherwise than 0.x did,
// rewritten so that they find what they used to. Only for saved rules:
// `msg.payload.rules` is tested as conditions.

import { ComparatorType } from '../../const';
import type { Rule } from '../../nodes/get-entities';
import { PropertySelectorType } from '../const';

const ordered: Record<string, string> = {
    lt: '<',
    lte: '<=',
    gt: '>',
    gte: '>=',
    // Only stored by very old flows
    '<': '<',
    '<=': '<=',
    '>': '>',
    '>=': '>=',
    less_than: '<',
    greater_than: '>',
};
const equality: Record<string, string> = { is: '=', is_not: '!=' };

// Home Assistant sends these as text, which 0.x ordered as text
const dateProperties = ['last_changed', 'last_updated'];

// 0.x added it to each state as it searched
const ELAPSED = 'timeSinceChangedMs';
const elapsed = '$millis() - $toMillis($entity().last_changed)';

const PLAIN_PATH = /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/;
// A context key, with the store it names
const STORE_KEY = /^#:\((.*?)\)::(.*)$/;

/** The JSONata that reads a value only known when the node runs. */
function lookUp(value: string, valueType: string): string | undefined {
    if (valueType === 'msg') {
        const path = value.replace(/^msg\./, '');
        const parts = path.split('.');
        // Other paths mean something else to JSONata, and Node-RED takes
        // `msg` in an expression for the message itself
        return PLAIN_PATH.test(path) && !parts.includes('msg')
            ? parts.map((part) => `\`${part}\``).join('.')
            : undefined;
    }
    if (valueType !== 'flow' && valueType !== 'global') return undefined;

    const named = value.match(STORE_KEY);
    // The key, then the store
    const args = (named ? [named[2], named[1]] : [value]).map((arg) =>
        JSON.stringify(arg),
    );
    return `$${valueType}Context(${args.join(', ')})`;
}

function dateExpression({
    property,
    logic,
    value,
    valueType,
}: Rule): string | undefined {
    const operator = ordered[logic];
    if (!operator) return undefined;

    const compare = (to: string) => `$entity().${property} ${operator} ${to}`;
    if (valueType === 'str') return compare(JSON.stringify(value));

    const source = lookUp(value, valueType);
    // Anything but text found nothing, and is an error to JSONata
    return source
        ? `($v := ${source}; $type($v) = "string" ? ${compare('$v')} : false)`
        : undefined;
}

function elapsedExpression({
    logic,
    value,
    valueType,
}: Rule): string | undefined {
    const operator = ordered[logic] ?? equality[logic];
    if (!operator) return undefined;

    // A number never equalled a text, so `is not` one passed every entity
    if (valueType === 'str' && equality[logic]) {
        return logic === ComparatorType.IsNot ? 'true' : undefined;
    }

    if (valueType === 'num' || valueType === 'str') {
        const number = Number(value);
        return value.trim() && Number.isFinite(number)
            ? `${elapsed} ${operator} ${number}`
            : undefined;
    }

    const source = lookUp(value, valueType);
    if (!source) return undefined;

    // Equality was strict: only a number could equal it
    if (equality[logic]) {
        const otherwise = logic === ComparatorType.IsNot;
        return `($v := ${source}; $type($v) = "number" ? ${elapsed} ${operator} $v : ${otherwise})`;
    }

    // Order took a number as text too
    const isNumberExpression = `($type($v) = "string" ? $contains($v, /^\\d+(\\.\\d+)?$/) : $type($v) = "number")`;
    return `($v := ${source}; ${isNumberExpression} ? ${elapsed} ${operator} $number($v) : false)`;
}

/** `rule`, or the one that finds what it did in 0.x. */
export function keepOldRuleResults(rule: Rule): Rule {
    const { condition, property, logic, valueType } = rule;
    if (condition !== undefined && condition !== PropertySelectorType.State) {
        return rule;
    }

    // 0.x compared the items of a number list as text
    if (
        valueType === 'num' &&
        (logic === ComparatorType.Includes ||
            logic === ComparatorType.DoesNotInclude)
    ) {
        return { ...rule, valueType: 'str' };
    }

    let expression: string | undefined;
    if (property === ELAPSED) {
        expression = elapsedExpression(rule);
    } else if (dateProperties.includes(property)) {
        expression = dateExpression(rule);
    }

    return expression
        ? {
              ...rule,
              logic: ComparatorType.JSONata,
              value: expression,
              valueType: 'jsonata',
          }
        : rule;
}
