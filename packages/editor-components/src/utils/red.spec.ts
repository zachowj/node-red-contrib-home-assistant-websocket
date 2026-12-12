import { afterEach, describe, expect, it, vi } from 'vitest';

import { getRed } from './red.js';

describe('getRed', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('returns undefined when RED is absent', () => {
        vi.stubGlobal('window', {});
        expect(getRed()).toBeUndefined();
    });

    it('returns undefined without a window', () => {
        expect(getRed()).toBeUndefined();
    });

    it('exposes only allowlisted members', () => {
        const fn = vi.fn();
        vi.stubGlobal('window', {
            RED: {
                settings: { context: undefined },
                events: { on: fn },
                editor: { editJSON: fn },
            },
        });
        const red = getRed();
        expect(red?.editor?.editJSON).toBe(fn);
        expect(red).not.toHaveProperty('events');
    });
});
