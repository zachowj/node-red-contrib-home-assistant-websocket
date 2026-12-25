import type { Jsonata } from './data-keys';
import { literalPairs } from './data-keys';

/**
 * Node-RED evaluates a text that names `msg` anywhere, in a string or comment
 * too, against `{ msg }` rather than the message, so that a bare name gives
 * nothing. The pattern is that of its `prepareJSONataExpression`.
 */
export const namesMsg = (text: string): boolean =>
    /(^|[^a-zA-Z0-9_'".])msg([^a-zA-Z0-9_'"]|$)/.test(text);

/** A value of a JSONata object literal that only the message can give. */
export class Expression {
    constructor(readonly source: string) {}
}

export interface SplitEntry {
    key: string;
    /** The literal's value, or the `Expression` that yields it. */
    value: unknown;
    /** The whole `"key": value` pair, as written. */
    pair: string;
}

export type SplitResult =
    | {
          ok: true;
          entries: SplitEntry[];
          /** The expression with only these pairs, `''` for none. */
          join: (pairs: string[]) => string;
      }
    | { ok: false; reason: 'parseJsonata' | 'notObject' | 'assigns' };

/** Marks a value that isn't written out as a literal. */
const COMPUTED = Symbol('computed');

function literalValue(node: any): unknown {
    if (node.predicate || node.group || node.keepArray) return COMPUTED;
    if (['string', 'number', 'value'].includes(node.type)) return node.value;
    if (node.type !== 'unary') return COMPUTED;
    if (node.value === '[') {
        const items = (node.expressions as any[]).map(literalValue);
        return items.includes(COMPUTED) ? COMPUTED : items;
    }
    const pairs = literalPairs(node);
    if (!pairs) return COMPUTED;
    const entries = pairs.map(
        ([key, value]) => [key, literalValue(value)] as const,
    );
    // JSONata fails on a key written twice, so that is no literal
    return new Set(pairs.map(([key]) => key)).size === pairs.length &&
        entries.every(([, value]) => value !== COMPUTED)
        ? Object.fromEntries(entries)
        : COMPUTED;
}

const assigns = (node: unknown): boolean =>
    typeof node === 'object' &&
    node !== null &&
    ((node as { type?: string }).type === 'bind' ||
        Object.values(node).some(assigns));

/** Two trees of the same source differ only in where their tokens are. */
const shapeOf = (node: unknown) =>
    JSON.stringify(node, (key, value) =>
        key === 'position' ? undefined : value,
    );

/**
 * Comments, strings and names in backticks, which may hold any bracket or
 * comma.
 */
const OPAQUE = /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`[^`]*`/y;

/** Where a `/` starts a regular expression rather than divides. */
const BEFORE_REGEX = /(?:^|[([{,:;?=!<>+\-*/&|^~.]|\b(?:and|or|in))$/;

/** The end of the regular expression at `start`, as JSONata reads it. */
function regexEnd(text: string, start: number): number {
    let depth = 0;
    for (let i = start + 1; i < text.length; i++) {
        const char = text[i];
        if (char === '\\') i++;
        else if (char === '/' && depth === 0) return i + 1;
        else if ('([{'.includes(char)) depth++;
        else if (')]}'.includes(char)) depth--;
    }
    return text.length;
}

/**
 * Where the object literal that `text` holds opens and closes, and where the
 * commas and colons between its own pairs are.
 */
function scan(text: string) {
    let depth = 0;
    let open = -1;
    let close = -1;
    const commas: number[] = [];
    const colons: number[] = [];
    // the code so far, to tell what a `/` is: a string counts as a value and a
    // comment as space
    let code = '';

    for (let i = 0; i < text.length;) {
        OPAQUE.lastIndex = i;
        const opaque = OPAQUE.exec(text)?.[0];
        if (opaque) {
            code += opaque.startsWith('/*') ? ' ' : '"';
            i += opaque.length;
            continue;
        }
        const char = text[i];
        if (char === '/' && BEFORE_REGEX.test(code.trimEnd())) {
            i = regexEnd(text, i);
            code += '"';
            continue;
        }
        if ('([{'.includes(char)) {
            if (depth === 0 && open < 0) open = i;
            depth++;
        } else if (')]}'.includes(char)) {
            depth--;
            if (depth === 0) close = i;
        } else if (depth === 1 && char === ',') {
            commas.push(i);
        } else if (depth === 1 && char === ':') {
            colons.push(i);
        }
        code += char;
        i++;
    }
    return { open, close, commas, colons };
}

/**
 * Takes a JSONata expression that is a plain object literal apart into its
 * pairs. The tree gives no position a value starts at, so a scanner finds the
 * pairs, and each value's source has to parse back to its part of the tree.
 */
export function splitExpression(data: string, parse: Jsonata): SplitResult {
    let tree: any;
    try {
        tree = parse(data).ast();
    } catch {
        return { ok: false, reason: 'parseJsonata' };
    }
    if (assigns(tree)) return { ok: false, reason: 'assigns' };

    const notObject = { ok: false, reason: 'notObject' } as const;
    const pairs = literalPairs(tree);
    if (!pairs || new Set(pairs.map(([key]) => key)).size !== pairs.length) {
        return notObject;
    }

    const { open, close, commas, colons } = scan(data);
    const bounds = [open, ...commas, close];
    if (pairs.length && bounds.length !== pairs.length + 1) return notObject;

    const entries: SplitEntry[] = [];
    for (const [index, [key, node]] of pairs.entries()) {
        const start = bounds[index] + 1;
        const end = bounds[index + 1];
        const colon = colons.find((at) => at >= start && at < end);
        if (colon === undefined) return notObject;
        const source = data.slice(colon + 1, end).trim();
        try {
            if (shapeOf(parse(source).ast()) !== shapeOf(node)) {
                return notObject;
            }
        } catch {
            return notObject;
        }
        const literal = literalValue(node);
        entries.push({
            key,
            value: literal === COMPUTED ? new Expression(source) : literal,
            pair: data.slice(start, end).trim(),
        });
    }

    return {
        ok: true,
        entries,
        join: (kept) =>
            kept.length
                ? `${data.slice(0, open)}{\n  ${kept.join(',\n  ')}\n}${data.slice(close + 1)}`
                : '',
    };
}
