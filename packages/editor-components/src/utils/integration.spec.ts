import { describe, expect, it } from 'vitest';

import { compareVersion } from './integration.js';

describe('compareVersion', () => {
    it.each([
        ['1.6.0', '1.6.0', true],
        ['1.6.0', '1.10.0', true],
        ['1.6.0', '1.5.9', false],
    ])('%s is met by %s: %s', (required, current, met) => {
        expect(compareVersion(required, current)).toBe(met);
    });
});
