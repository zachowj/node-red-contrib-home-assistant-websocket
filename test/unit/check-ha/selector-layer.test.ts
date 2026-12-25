import { describe, expect, it } from 'vitest';

import { SAMPLE_VALUES } from '../../../scripts/check-ha/samples';
import {
    type Check,
    runSelectorLayer,
} from '../../../scripts/check-ha/selector-layer';

const services = {
    light: {
        turn_on: {
            fields: {
                brightness: { selector: { number: { max: 255 } } },
                extra: {
                    fields: { flash: { selector: { text: {} } } },
                },
                rule: { selector: { trigger: {} } },
            },
        },
        // a service may have no description at all
        toggle: null,
    },
};

/** An image whose Python refuses any text value. */
const python = async (mode: string, input?: unknown) =>
    mode === 'services'
        ? { version: '2026.1.0', services }
        : (input as Check[]).map(({ value }) =>
              typeof value === 'string' ? 'expected a number' : null,
          );

describe('runSelectorLayer', () => {
    it('validates each field with its own selector', async () => {
        const { version, results } = await runSelectorLayer(
            python,
            SAMPLE_VALUES,
        );

        expect(version).toBe('2026.1.0');
        expect(results).toEqual([
            {
                layer: 'selector',
                action: 'light.turn_on',
                field: 'brightness',
                data: { brightness: 0 },
                status: 'accepted',
            },
            {
                layer: 'selector',
                action: 'light.turn_on',
                field: 'flash',
                data: { flash: '1' },
                status: 'rejected',
                message: 'expected a number',
            },
            {
                layer: 'selector',
                action: 'light.turn_on',
                field: 'rule',
                status: 'skipped',
                reason: 'jsonata-only',
                selector: 'trigger',
            },
        ]);
    });
});
