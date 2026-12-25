import { isPlainObject } from '@ha-websocket/editor-components/field-schema';
import type jsonata from 'jsonata';

/** The editor passes Node-RED's own, so the bundle doesn't carry a second. */
type Jsonata = typeof jsonata;

/**
 * The keys of an expression that is a plain object literal with literal keys.
 * A filter, group or `[]` after the object, or a computed key (a bare name is
 * one), leaves the keys unknown until it runs.
 */
function literalKeys(expression: string, parse: Jsonata): string[] {
    const node = parse(expression).ast() as any;
    const plain =
        node.type === 'unary' &&
        node.value === '{' &&
        !node.predicate &&
        !node.group &&
        !node.keepArray;
    if (!plain) return [];
    const keys = (node.lhs as any[][]).map(([key]) => key);
    return keys.every((key) => key.type === 'string')
        ? keys.map((key) => key.value as string)
        : [];
}

/**
 * The keys the node's Data sets, as far as its text alone shows them. Data
 * that doesn't parse, or of another type, shows none.
 */
export function dataKeys(
    data: string,
    dataType: string,
    parse: Jsonata,
): string[] {
    try {
        if (dataType === 'jsonata') return literalKeys(data, parse);
        if (dataType !== 'json') return [];
        const parsed: unknown = JSON.parse(data);
        return isPlainObject(parsed) ? Object.keys(parsed) : [];
    } catch {
        return [];
    }
}
