import { isPlainObject } from '@ha-websocket/editor-components/field-schema';
import type jsonata from 'jsonata';

/** The editor passes Node-RED's own, so the bundle doesn't carry a second. */
export type Jsonata = typeof jsonata;

/**
 * The pairs of a tree that is a plain object literal with literal keys, else
 * `undefined`. A filter, group or `[]` after the object, or a computed key (a
 * bare name is one), leaves the keys unknown until it runs.
 */
export function literalPairs(node: any): [string, any][] | undefined {
    const plain =
        node.type === 'unary' &&
        node.value === '{' &&
        !node.predicate &&
        !node.group &&
        !node.keepArray;
    if (!plain) return undefined;
    const pairs = node.lhs as [any, any][];
    return pairs.every(([key]) => key.type === 'string')
        ? pairs.map(([key, value]) => [key.value as string, value])
        : undefined;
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
        if (dataType === 'jsonata') {
            const pairs = literalPairs(parse(data).ast()) ?? [];
            return pairs.map(([key]) => key);
        }
        if (dataType !== 'json') return [];
        const parsed: unknown = JSON.parse(data);
        return isPlainObject(parsed) ? Object.keys(parsed) : [];
    } catch {
        return [];
    }
}
