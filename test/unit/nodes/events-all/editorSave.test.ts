import { describe, expect, it } from 'vitest';

import { trimEventType } from '../../../../src/nodes/events-all/editorSave';

describe('events-all save values', () => {
    it('trims the event type', () => {
        expect(trimEventType('  call_service ')).toBe('call_service');
        expect(trimEventType('  ')).toBe('');
    });
});
