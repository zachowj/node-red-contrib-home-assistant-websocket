import { describe, expect, it } from 'vitest';

import { editorRules } from '../../../../src/nodes/get-history/editorRules';

describe('get-history editor rules', () => {
    it.each([
        ['regex', true],
        ['equals', false],
    ])('types a pattern when the id is %s', (entityIdType, regex) => {
        expect(editorRules({ entityIdType })).toEqual({
            'node-input-entityId': { regex },
        });
    });
});
