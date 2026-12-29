import { describe, expect, it } from 'vitest';

import {
    hasBaseUrlFormat,
    hostToSave,
    savedFlags,
} from '../../../../src/nodes/config-server/editorSave';

describe('hostToSave', () => {
    it('drops surrounding spaces and trailing slashes', () => {
        expect(hostToSave('  http://ha.local:8123//  ')).toBe(
            'http://ha.local:8123',
        );
    });

    it.each(['', '  ', '/'])('leaves %j as it is', (host) => {
        expect(hostToSave(host)).toBe(host);
    });
});

describe('hasBaseUrlFormat', () => {
    it.each([
        'http://ha.local:8123',
        'https://ha.example.com',
        // eslint-disable-next-line no-template-curly-in-string
        '${HA_URL}',
    ])('takes %s', (host) => {
        expect(hasBaseUrlFormat(host)).toBe(true);
    });

    it.each([
        '',
        'ha.local',
        'ha.local:8123',
        'http://ha.local:8123/path',
        'HTTP://ha.local',
        'http://ha.local:80',
        'ha.local/<b>x</b>',
    ])('refuses %j', (host) => {
        expect(hasBaseUrlFormat(host)).toBe(false);
    });
});

describe('savedFlags', () => {
    it('always checks certificates for the add-on', () => {
        expect(savedFlags(true, true)).toStrictEqual({
            addon: true,
            rejectUnauthorizedCerts: true,
        });
    });

    it.each([true, false])(
        'saves the inverse of accepting certificates (%s)',
        (accept) => {
            expect(savedFlags(false, accept)).toStrictEqual({
                rejectUnauthorizedCerts: !accept,
                connectionDelay: false,
            });
        },
    );
});
