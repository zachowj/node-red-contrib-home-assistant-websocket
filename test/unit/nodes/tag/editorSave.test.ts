import { describe, expect, it } from 'vitest';

import { savedList } from '../../../../src/nodes/tag/editorSave';

describe('tag savedList', () => {
    it('saves no tags when none was chosen', () => {
        expect(savedList([''])).toEqual([]);
    });

    it('drops blanks and repeats, keeping the rest in order', () => {
        expect(
            savedList(['__ALL_TAGS__', '', 'abc', '  ', ' abc ', 'abc']),
        ).toEqual(['__ALL_TAGS__', 'abc', ' abc ']);
    });
});
