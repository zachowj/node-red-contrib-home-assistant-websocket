import { describe, expect, it } from 'vitest';

import {
    inputCount,
    savedSentences,
} from '../../../../src/nodes/sentence/editorSave';

describe('sentence save values', () => {
    it.each([
        ['trigger', 0],
        ['response', 1],
    ])('gives a %s node its inputs', (mode, inputs) => {
        expect(inputCount(mode)).toBe(inputs);
    });
});

describe('savedSentences', () => {
    it('drops empty strings and nothing else', () => {
        expect(savedSentences(['one', '', '  ', 'one'])).toEqual([
            'one',
            '  ',
            'one',
        ]);
    });
});
