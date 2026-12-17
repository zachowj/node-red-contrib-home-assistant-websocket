import { describe, expect, it } from 'vitest';

import { fillPlaceholders } from './description-placeholders.js';

describe('fillPlaceholders', () => {
    it('substitutes known placeholders', () => {
        expect(
            fillPlaceholders('See {docs_url} for {name}.', {
                docs_url: 'https://example.com',
                name: 'x',
            }),
        ).toBe('See https://example.com for x.');
    });

    it('drops unknown placeholders instead of showing braces', () => {
        expect(fillPlaceholders('See {docs_url}.', {})).toBe('See .');
        expect(fillPlaceholders('See {docs_url}.', undefined)).toBe('See .');
    });

    it('leaves other braces alone', () => {
        expect(fillPlaceholders('Send {"a": 1} or {}', undefined)).toBe(
            'Send {"a": 1} or {}',
        );
    });

    it('does not substitute inside substituted values', () => {
        expect(fillPlaceholders('{a}', { a: '{b}', b: 'x' })).toBe('{b}');
    });

    it('keeps markup as plain text and ignores inherited keys', () => {
        expect(fillPlaceholders('{a}{constructor}', { a: '<b>x</b>' })).toBe(
            '<b>x</b>',
        );
    });

    it('stringifies non-string values', () => {
        expect(fillPlaceholders('{n}', { n: 3 } as never)).toBe('3');
    });
});
