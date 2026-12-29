import { describe, expect, it } from 'vitest';

import {
    editorRules,
    isAddonUrl,
} from '../../../../src/nodes/config-server/editorRules';

const labels = (statusHourCycle: string) =>
    Object.values(editorRules({ statusHourCycle })).map(
        ({ textContent }) => textContent as string,
    );

describe('config server editor rules', () => {
    it('names the time formats after an example time', () => {
        const [minutes, seconds, milliseconds] = labels('default');

        expect(minutes).toContain('3:04');
        expect(seconds).toContain('3:04:05');
        expect(milliseconds).toMatch(/3:04:05[.,]006/);
    });

    it('names them in the chosen hour cycle', () => {
        expect(labels('h12')).toEqual([
            expect.stringContaining('AM'),
            expect.stringContaining('AM'),
            expect.stringContaining('AM'),
        ]);
        expect(labels('h23')).toEqual([
            '03:04',
            '03:04:05',
            expect.stringMatching(/^03:04:05[.,]006$/),
        ]);
    });
});

describe('isAddonUrl', () => {
    it.each(['http://hassio/homeassistant', 'http://supervisor/core'])(
        'knows the add-on URL %s',
        (host) => {
            expect(isAddonUrl(host)).toBe(true);
        },
    );

    it.each(['', 'http://supervisor/core/', 'http://homeassistant:8123'])(
        'takes %j for a URL of its own',
        (host) => {
            expect(isAddonUrl(host)).toBe(false);
        },
    );
});
