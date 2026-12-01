import { describe, expect, it } from 'vitest';

import { companionVersionAtLeast } from '../../../src/helpers/companionVersion';

describe('companionVersionAtLeast', function () {
    it.each([
        ['4.2.4', true],
        ['4.3.0', true],
        ['4.2.3', false],
        ['0.0.0', false],
        ['', false],
        ['dev', false],
    ])('%s is at least 4.2.4: %s', function (version, expected) {
        expect(companionVersionAtLeast(version, '4.2.4')).toBe(expected);
    });
});
