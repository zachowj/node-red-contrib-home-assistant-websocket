import { describe, expect, it } from 'vitest';

import { savedIds } from '../../../../src/nodes/zone/editorSave';

describe('zone savedIds', () => {
    it('drops whitespace, blanks and repeats, keeping the order', () => {
        expect(
            savedIds([
                'person.alex',
                ' person. alex ',
                '',
                ' \t',
                'device_tracker.phone',
                'person.alex',
            ]),
        ).toEqual(['person.alex', 'device_tracker.phone']);
    });
});
