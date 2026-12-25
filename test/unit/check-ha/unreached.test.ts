import { describe, expect, it } from 'vitest';

import { compareUnreached } from '../../../scripts/check-ha/unreached';

const expected = { 'not registered': ['nest.set_fan_timer'] };
const nest = {
    action: 'nest.set_fan_timer',
    reason: 'not registered' as const,
};

describe('compareUnreached', () => {
    it('passes an action expected not to be reached', () => {
        expect(compareUnreached([nest], expected)).toEqual({
            unexpected: [],
            stale: [],
        });
    });

    it('finds one that stopped being reached', () => {
        const light = {
            action: 'light.turn_on',
            reason: 'not registered' as const,
        };

        expect(compareUnreached([nest, light], expected).unexpected).toEqual([
            light,
        ]);
    });

    it('finds one not reached for another reason than expected', () => {
        const gone = { ...nest, reason: 'gone when called' as const };

        expect(compareUnreached([gone], expected)).toEqual({
            unexpected: [gone],
            stale: ['nest.set_fan_timer'],
        });
    });

    it('takes what the check leaves alone as expected', () => {
        const stop = {
            action: 'homeassistant.stop',
            reason: 'would stop Home Assistant' as const,
        };

        expect(compareUnreached([nest, stop], expected).unexpected).toEqual([]);
    });
});
