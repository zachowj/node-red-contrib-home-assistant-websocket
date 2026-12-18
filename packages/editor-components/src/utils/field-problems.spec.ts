import { describe, expect, it } from 'vitest';

import {
    dataHasKey,
    expressionIsBalanced,
    fieldProblems,
} from './field-problems.js';
import type { FieldSection } from './field-schema.js';

const schema = (...fields: FieldSection['fields']): FieldSection[] => [
    { label: '', fields },
];

describe('expressionIsBalanced', () => {
    it('accepts balanced brackets and closed quotes', () => {
        expect(expressionIsBalanced('$a[0].b & "x)"')).toBe(true);
        expect(expressionIsBalanced("{'a': [1, (2)]}")).toBe(true);
    });
    it('rejects open brackets, stray closers and open quotes', () => {
        expect(expressionIsBalanced('foo(')).toBe(false);
        expect(expressionIsBalanced('a]')).toBe(false);
        expect(expressionIsBalanced('[(])')).toBe(false);
        expect(expressionIsBalanced('"abc')).toBe(false);
    });
    it('honours escapes in quotes', () => {
        expect(expressionIsBalanced('"a\\"b"')).toBe(true);
    });
});

describe('dataHasKey', () => {
    it('is true only for valid JSON objects holding the key', () => {
        expect(dataHasKey('{"a":1}', 'a')).toBe(true);
        expect(dataHasKey('{"a":1}', 'b')).toBe(false);
        expect(dataHasKey('nope', 'a')).toBe(false);
        expect(dataHasKey('[1]', 'a')).toBe(false);
        expect(dataHasKey(undefined, 'a')).toBe(false);
    });
});

describe('fieldProblems', () => {
    it('flags structured text that did not parse, and nothing else', () => {
        const field = { name: 'o', label: 'O', selector: { location: {} } };
        const problem = (value: unknown) =>
            fieldProblems(schema(field), { o: { type: 'value', value } });
        expect(problem('{"a": ')).toMatchObject([{ name: 'o', kind: 'value' }]);
        expect(problem({ a: 1 })).toEqual([]);
        expect(problem([1])).toEqual([]);
        expect(problem({})).toEqual([]);
    });

    it('accepts a string for an object field', () => {
        const field = { name: 'o', label: 'O', selector: { object: {} } };
        expect(
            fieldProblems(schema(field), {
                o: { type: 'value', value: 'Play' },
            }),
        ).toEqual([]);
    });

    const required = { name: 'r', label: 'R', required: true };

    it('hints a required field with no value', () => {
        expect(fieldProblems(schema(required), {})).toMatchObject([
            { name: 'r', kind: 'required' },
        ]);
        expect(
            fieldProblems(schema(required), {
                r: { type: 'value', value: '' },
            }),
        ).toMatchObject([{ kind: 'required' }]);
    });

    it('covers a required media field with media_content_id in data', () => {
        const media = { ...required, name: 'media', selector: { media: {} } };
        const data = '{"media_content_id":"x","media_content_type":"music"}';
        expect(fieldProblems(schema(media), {}, { data })).toEqual([]);
        expect(fieldProblems(schema(media), {})).toMatchObject([
            { name: 'media', kind: 'required' },
        ]);
        // only a media selector is covered this way
        expect(fieldProblems(schema(required), {}, { data })).toMatchObject([
            { kind: 'required' },
        ]);
    });

    it('hints a required media field that holds no content ID', () => {
        const media = { ...required, name: 'media', selector: { media: {} } };
        const value = (v: unknown) => ({ media: { type: 'value', value: v } });
        expect(fieldProblems(schema(media), value({}))).toMatchObject([
            { kind: 'required' },
        ]);
        expect(
            fieldProblems(schema(media), value({ media_content_type: 'x' })),
        ).toMatchObject([{ kind: 'required' }]);
        expect(
            fieldProblems(schema(media), value({ media_content_id: 'a' })),
        ).toEqual([]);
    });

    it('counts false and 0 as values', () => {
        expect(
            fieldProblems(schema(required), {
                r: { type: 'value', value: false },
            }),
        ).toEqual([]);
        expect(
            fieldProblems(schema(required), { r: { type: 'value', value: 0 } }),
        ).toEqual([]);
    });

    it('is covered when data is JSON holding the key', () => {
        expect(
            fieldProblems(schema(required), {}, { data: '{"r":1}' }),
        ).toEqual([]);
        expect(
            fieldProblems(schema(required), {}, { data: '{"x":1}' }),
        ).toHaveLength(1);
    });

    it('does not report hidden unincluded required fields', () => {
        expect(
            fieldProblems(schema(required), {}, { hidden: new Set(['r']) }),
        ).toEqual([]);
        expect(
            fieldProblems(
                schema(required),
                { r: { type: 'msg', value: 'x' } },
                { hidden: new Set(['r']) },
            ),
        ).toEqual([]);
    });

    it('does not report optional fields that are not included', () => {
        expect(
            fieldProblems(
                schema({ name: 'o', label: 'O', selector: { text: {} } }),
                {},
            ),
        ).toEqual([]);
    });

    it('flags unbalanced JSONata as an expression problem', () => {
        const problems = fieldProblems(schema(required), {
            r: { type: 'jsonata', value: 'foo(' },
        });
        expect(problems).toMatchObject([{ name: 'r', kind: 'expression' }]);
    });

    it('warns of a negative duration unless the selector allows it', () => {
        const value = { d: { type: 'value', value: { minutes: -5 } } };
        const plain = { name: 'd', label: 'D', selector: { duration: {} } };
        const allowed = {
            name: 'd',
            label: 'D',
            selector: { duration: { allow_negative: true } },
        };
        expect(fieldProblems(schema(plain), value)).toMatchObject([
            { name: 'd', kind: 'value' },
        ]);
        expect(fieldProblems(schema(allowed), value)).toEqual([]);
        expect(
            fieldProblems(schema(plain), {
                d: { type: 'value', value: { minutes: 5 } },
            }),
        ).toEqual([]);
    });

    it('warns of a fixed number outside the range and an unknown option', () => {
        const n = {
            name: 'n',
            label: 'N',
            selector: { number: { min: 1, max: 5 } },
        };
        const s = {
            name: 's',
            label: 'S',
            selector: { select: { options: ['a', 'b'] } },
        };
        const problems = fieldProblems(schema(n, s), {
            n: { type: 'value', value: 9 },
            s: { type: 'value', value: 'z' },
        });
        expect(problems.map((p) => [p.name, p.kind])).toEqual([
            ['n', 'value'],
            ['s', 'value'],
        ]);
        expect(
            fieldProblems(schema(n, s), {
                n: { type: 'value', value: 3 },
                s: { type: 'value', value: 'a' },
            }),
        ).toEqual([]);
    });
});
