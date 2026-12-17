import { describe, expect, it, vi } from 'vitest';

import { loadActionLabels } from '../../../src/nodes/action/editor/translations';

const schema = [
    { label: '', fields: [{ name: 'brightness', label: 'brightness' }] },
];

describe('loadActionLabels', () => {
    it('asks for the services and selector categories of the domain only', async () => {
        const fetch = vi.fn().mockResolvedValue({
            'component.light.services.turn_on.fields.brightness.name': 'B',
        });
        const labels = await loadActionLabels(fetch, schema, {
            domain: 'light',
            service: 'turn_on',
        });
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(fetch).toHaveBeenCalledWith('services', ['light']);
        expect(fetch).toHaveBeenCalledWith('selector', ['light']);
        expect(labels?.fields?.brightness.label).toBe('B');
    });

    it('makes no request for script actions', async () => {
        const fetch = vi.fn();
        expect(
            await loadActionLabels(fetch, schema, {
                domain: 'script',
                service: 'my_script',
            }),
        ).toBeUndefined();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('keeps the fallback labels when the requests fail', async () => {
        const fetch = vi.fn().mockRejectedValue(new Error('no'));
        expect(
            await loadActionLabels(fetch, schema, {
                domain: 'light',
                service: 'turn_on',
            }),
        ).toEqual({});
    });

    it('keeps one category when the other fails', async () => {
        const fetch = vi.fn(async (category: string) => {
            if (category === 'selector') throw new Error('no');
            return {
                'component.light.services.turn_on.fields.brightness.name': 'B',
            };
        });
        const labels = await loadActionLabels(fetch, schema, {
            domain: 'light',
            service: 'turn_on',
        });
        expect(labels?.fields?.brightness.label).toBe('B');
    });
});
