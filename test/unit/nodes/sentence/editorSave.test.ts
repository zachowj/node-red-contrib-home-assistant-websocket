import { describe, expect, it } from 'vitest';

import { inputCount } from '../../../../src/nodes/sentence/editorSave';

describe('sentence save values', () => {
    it.each([
        ['trigger', 0],
        ['response', 1],
    ])('gives a %s node its inputs', (mode, inputs) => {
        expect(inputCount(mode)).toBe(inputs);
    });
});
