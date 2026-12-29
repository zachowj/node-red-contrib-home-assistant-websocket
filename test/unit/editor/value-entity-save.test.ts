import { describe, expect, it } from 'vitest';

import { inputCount } from '../../../src/editor/valueEntitySave';

describe('value entity save', () => {
    it.each([
        ['listen', 0],
        ['get', 1],
        ['set', 1],
        // a node saved without a mode runs in set mode
        ['', 1],
    ])('gives a node in %j mode %i inputs', (mode, inputs) => {
        expect(inputCount(mode)).toBe(inputs);
    });
});
