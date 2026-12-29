import { describe, expect, it } from 'vitest';

import { editorRules } from '../../../../src/nodes/time/editorRules';

describe('time editor rules', () => {
    it.each([
        ['sensor.a', 'sensor.a'],
        [undefined, ''],
    ])('suggests the properties of %s', (entityId, expected) => {
        expect(editorRules({ entityId })).toEqual({
            'node-input-property': { entityId: expected },
        });
    });
});
