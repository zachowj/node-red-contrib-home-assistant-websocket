import { describe, expect, it } from 'vitest';

import { CAPTURE_CSS } from '../../../scripts/docs-screenshots/capture-style';

describe('CAPTURE_CSS', () => {
    it('hides the social bar banner', () => {
        expect(CAPTURE_CSS).toContain('#ha-social-bar');
    });

    it('hides Node-RED notifications', () => {
        expect(CAPTURE_CSS).toContain('#red-ui-notifications');
    });

    it('hides with !important so editor styles cannot win', () => {
        expect(CAPTURE_CSS).toMatch(/display:\s*none\s*!important/);
    });
});
