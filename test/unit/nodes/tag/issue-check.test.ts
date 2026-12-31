import { describe, expect, it } from 'vitest';

import { TAGS_ALL } from '../../../../src/const';
import issueCheck from '../../../../src/nodes/tag/issue-check';

describe('tag references', () => {
    it('leaves out all tags and blank entries', () => {
        expect(
            issueCheck({ tags: [TAGS_ALL, '', '   ', 'known'] } as any),
        ).toEqual({ references: [{ kind: 'tag', ids: ['known'] }] });
    });
});
