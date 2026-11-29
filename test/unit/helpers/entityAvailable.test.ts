import { describe, expect, it } from 'vitest';

import {
    companionSupportsInputEntity,
    companionSupportsSensorEntityAvailable,
    isDefaultAvailableConfig,
} from '../../../src/helpers/entityAvailable';

describe('entityAvailable helpers', function () {
    it('treats bool/true as the default Available config', function () {
        expect(isDefaultAvailableConfig('true', 'bool')).toBe(true);
        expect(isDefaultAvailableConfig('false', 'bool')).toBe(false);
        expect(isDefaultAvailableConfig('payload.connected', 'msg')).toBe(
            false,
        );
    });

    it('requires companion 4.2.4+ for custom Available', function () {
        expect(companionSupportsSensorEntityAvailable('0.0.0')).toBe(false);
        expect(companionSupportsSensorEntityAvailable('4.2.3')).toBe(false);
        expect(companionSupportsSensorEntityAvailable('4.2.4')).toBe(true);
        expect(companionSupportsSensorEntityAvailable('4.3.0')).toBe(true);
    });

    it('requires companion 5.1.0+ for input entity features', function () {
        expect(companionSupportsInputEntity('0.0.0')).toBe(false);
        expect(companionSupportsInputEntity('5.0.0')).toBe(false);
        expect(companionSupportsInputEntity('5.1.0')).toBe(true);
        expect(companionSupportsInputEntity('5.2.0')).toBe(true);
    });
});
