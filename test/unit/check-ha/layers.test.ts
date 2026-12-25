import { describe, expect, it } from 'vitest';

import { layersToRun } from '../../../scripts/check-ha/layers';

describe('layersToRun', () => {
    it('runs both by default, or the one asked for', () => {
        expect(layersToRun(undefined)).toEqual(['selector', 'service']);
        expect(layersToRun('selector')).toEqual(['selector']);
        expect(layersToRun('service')).toEqual(['service']);
    });

    it('refuses any other layer', () => {
        expect(() => layersToRun('services')).toThrow('services');
    });
});
