import { describe, expect, it, vi } from 'vitest';

import {
    loadActionDescription,
    loadActionLabels,
} from '../../../src/nodes/action/editor/translations';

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

describe('loadActionDescription', () => {
    const key = 'component.light.services.turn_on.description';

    it('returns the translated description with its placeholders filled', async () => {
        const fetch = vi
            .fn()
            .mockResolvedValue({ [key]: 'Turns on {thing}. {docs_url}' });
        expect(
            await loadActionDescription(
                fetch,
                { domain: 'light', service: 'turn_on' },
                { thing: 'lights' },
            ),
        ).toBe('Turns on lights.');
        expect(fetch).toHaveBeenCalledExactlyOnceWith('services', ['light']);
    });

    it('returns undefined when there is no translation', async () => {
        const fetch = vi.fn().mockResolvedValue({});
        expect(
            await loadActionDescription(fetch, {
                domain: 'light',
                service: 'turn_on',
            }),
        ).toBeUndefined();
    });

    it('returns undefined for a script, without a request', async () => {
        const fetch = vi.fn();
        expect(
            await loadActionDescription(fetch, {
                domain: 'script',
                service: 'x',
            }),
        ).toBeUndefined();
        expect(fetch).not.toHaveBeenCalled();
    });

    it('returns undefined when the request fails', async () => {
        const fetch = vi.fn().mockRejectedValue(new Error('no'));
        expect(
            await loadActionDescription(fetch, {
                domain: 'light',
                service: 'turn_on',
            }),
        ).toBeUndefined();
    });
});
