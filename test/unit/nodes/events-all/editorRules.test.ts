import { describe, expect, it } from 'vitest';

import { editorRules } from '../../../../src/nodes/events-all/editorRules';

describe('events-all editor rules', () => {
    it.each([
        ['', false],
        ['   ', false],
        ['call_service', true],
        [' call_service ', true],
    ])('warns while %j names no event', (eventType, hidden) => {
        expect(editorRules({ eventType })).toEqual({
            eventAlert: { hidden },
        });
    });
});
