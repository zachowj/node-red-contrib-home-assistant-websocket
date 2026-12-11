import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('editor resource helper', () => {
    let pending: {
        url: string;
        resolve: (value: unknown) => void;
        reject: () => void;
    }[];
    let getTranslations: typeof import('../../../src/editor/resources').getTranslations;

    const getJSON = vi.fn((url: string) => {
        const callbacks: {
            done?: (value: unknown) => void;
            fail?: () => void;
        } = {};
        pending.push({
            url,
            resolve: (value) => callbacks.done?.(value),
            reject: () => callbacks.fail?.(),
        });
        const jqXHR = {
            done: (callback: (value: unknown) => void) => {
                callbacks.done = callback;
                return jqXHR;
            },
            fail: (callback: () => void) => {
                callbacks.fail = callback;
                return jqXHR;
            },
        };
        return jqXHR;
    });

    const hue = { 'component.hue.device_automation.trigger_type.a': 'A' };

    beforeEach(async () => {
        pending = [];
        getJSON.mockClear();
        vi.stubGlobal('$', { getJSON });
        vi.stubGlobal('RED', { i18n: { lang: () => 'en-US' } });
        vi.resetModules();
        ({ getTranslations } = await import('../../../src/editor/resources'));
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('requests the server, category, locale and joined integrations', () => {
        getTranslations('server1', 'device_automation', ['hue', 'zha']);

        expect(pending.map((p) => p.url)).toEqual([
            'homeassistant/translations/server1?cat=device_automation&lang=en-US&integration=hue%2Czha',
        ]);
    });

    it('leaves out the integration filter when none is given', () => {
        getTranslations('server1', 'device_automation');

        expect(pending[0].url).toBe(
            'homeassistant/translations/server1?cat=device_automation&lang=en-US',
        );
    });

    it('shares one request between callers asking at the same time', async () => {
        const first = getTranslations('server1', 'device_automation', ['hue']);
        const second = getTranslations('server1', 'device_automation', ['hue']);
        pending[0].resolve(hue);

        expect(await first).toEqual(hue);
        expect(await second).toEqual(hue);
        expect(getJSON).toHaveBeenCalledTimes(1);
    });

    it('answers a later call from the remembered result', async () => {
        const first = getTranslations('server1', 'device_automation', ['hue']);
        pending[0].resolve(hue);
        await first;

        const later = await getTranslations('server1', 'device_automation', [
            'hue',
        ]);

        expect(later).toEqual(hue);
        expect(getJSON).toHaveBeenCalledTimes(1);
    });

    it('keeps results for different servers apart', async () => {
        getTranslations('server1', 'device_automation', ['hue']);
        getTranslations('server2', 'device_automation', ['hue']);

        expect(getJSON).toHaveBeenCalledTimes(2);
    });

    it('does not remember an empty result', async () => {
        const first = getTranslations('server1', 'device_automation', ['hue']);
        pending[0].resolve({});
        expect(await first).toEqual({});

        const second = getTranslations('server1', 'device_automation', ['hue']);
        pending[1].resolve(hue);

        expect(await second).toEqual(hue);
        expect(getJSON).toHaveBeenCalledTimes(2);
    });

    it('resolves a failed request to {} and does not remember it', async () => {
        const first = getTranslations('server1', 'device_automation', ['hue']);
        pending[0].reject();
        expect(await first).toEqual({});

        const second = getTranslations('server1', 'device_automation', ['hue']);
        pending[1].resolve(hue);

        expect(await second).toEqual(hue);
    });

    it.each([
        ['an array', ['component.hue.a']],
        ['a string', 'oops'],
        ['null', null],
    ])(
        'resolves %s response to {} and does not remember it',
        async (_, body) => {
            const first = getTranslations('server1', 'device_automation', [
                'hue',
            ]);
            pending[0].resolve(body);
            expect(await first).toEqual({});

            getTranslations('server1', 'device_automation', ['hue']);
            expect(getJSON).toHaveBeenCalledTimes(2);
        },
    );
});
