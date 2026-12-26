import { describe, expect, it } from 'vitest';

import { lockedLibraryVersion } from '../../../scripts/profile-states/prepare';

describe('lockedLibraryVersion', function () {
    it('reads the library version from a lockfile', function () {
        const lockfile = [
            '      home-assistant-js-websocket:',
            '        specifier: ^9.10.0',
            '  home-assistant-js-websocket@9.11.0:',
            '    resolution: {}',
        ].join('\n');

        expect(lockedLibraryVersion(lockfile)).toBe('9.11.0');
    });

    it('has no version for a lockfile without the library', function () {
        expect(lockedLibraryVersion('')).toBeUndefined();
    });
});
