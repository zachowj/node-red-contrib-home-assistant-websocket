// @vitest-environment jsdom
import jsonata from 'jsonata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe('action editor expression validator', () => {
    let validate: (value: unknown) => boolean;

    beforeAll(async () => {
        vi.stubGlobal('RED', { _: (key: string) => key });
        (window as unknown as { jsonata?: typeof jsonata }).jsonata = jsonata;
        const { default: editor } =
            await import('../../../src/nodes/action/editor/index');
        validate = editor.defaults.actionFields.validate as (
            value: unknown,
        ) => boolean;
    });

    afterAll(() => {
        delete (window as unknown as { jsonata?: typeof jsonata }).jsonata;
        vi.unstubAllGlobals();
    });

    const validateExpression = (value: string) =>
        validate({ field: { type: 'jsonata', value } });

    it.each([
        '$contains(payload, /\\(/)',
        "payload /* don't */",
        '$a[0].b & "x)"',
    ])('accepts valid expression %j', (expression) => {
        expect(validateExpression(expression)).toBe(true);
    });

    it.each(['(payload]', '$a +', 'foo(', '"abc'])(
        'rejects invalid expression %j',
        (expression) => {
            expect(validateExpression(expression)).toBe(false);
        },
    );

    it.each(['', '   '])('accepts blank expression %j', (expression) => {
        expect(validateExpression(expression)).toBe(true);
    });

    it('accepts a non-string or fixed value without validating it', () => {
        expect(validate({ field: { type: 'jsonata', value: 12 } })).toBe(true);
        expect(validate({ field: { type: 'value', value: '(payload]' } })).toBe(
            true,
        );
    });

    it('does not reject when no JSONata parser is available', () => {
        delete (window as unknown as { jsonata?: typeof jsonata }).jsonata;
        expect(() => validateExpression('$a +')).not.toThrow();
        expect(validateExpression('$a +')).toBe(true);
    });
});
