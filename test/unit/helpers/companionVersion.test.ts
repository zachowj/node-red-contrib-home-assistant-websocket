import { describe, expect, it } from 'vitest';

import { isCompanionTooOld } from '../../../src/helpers/companionVersion';

describe('isCompanionTooOld', function () {
    it.each([
        ['5.0.9', true],
        ['4.2.4', true],
        ['5.1.0', false],
        ['6.0.0', false],
        ['0.0.0', false],
        ['', false],
        ['dev', false],
    ])('%s is too old: %s', function (version, expected) {
        expect(isCompanionTooOld(version)).toBe(expected);
    });
});
