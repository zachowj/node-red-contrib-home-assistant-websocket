import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defineElement } from './define-element.js';

describe('defineElement', () => {
    const registry = new Map<string, unknown>();
    const define = vi.fn((tag: string, ctor: unknown) => {
        if (registry.has(tag)) throw new Error('already defined');
        registry.set(tag, ctor);
    });

    beforeEach(() => {
        registry.clear();
        define.mockClear();
        vi.stubGlobal('customElements', {
            get: (tag: string) => registry.get(tag),
            define,
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('defines a new tag', () => {
        class A {}
        defineElement('ha-ws-a', A as unknown as CustomElementConstructor);
        expect(define).toHaveBeenCalledWith('ha-ws-a', A);
    });

    it('skips an already defined tag with a warning instead of throwing', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        class A {}
        class B {}
        defineElement('ha-ws-a', A as unknown as CustomElementConstructor);
        expect(() =>
            defineElement('ha-ws-a', B as unknown as CustomElementConstructor),
        ).not.toThrow();
        expect(define).toHaveBeenCalledTimes(1);
        expect(registry.get('ha-ws-a')).toBe(A);
        expect(warn).toHaveBeenCalled();
    });
});
