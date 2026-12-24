// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe('isCurrentVersion', () => {
    let isCurrentVersion: typeof import('../../../src/editor/version').isCurrentVersion;

    beforeAll(async () => {
        // No version settings: the server exposes none
        vi.stubGlobal('RED', {
            settings: { get: (_key: string, def: unknown) => def },
        });
        ({ isCurrentVersion } = await import('../../../src/editor/version'));
    });

    afterAll(() => {
        vi.unstubAllGlobals();
    });

    it.each([
        ['ha-sensor', 0, false],
        ['ha-sensor', 1, false],
        ['ha-sensor', 2, true],
        ['server-state-changed', 0, false],
        ['ha-button', 0, true],
    ])('a %s node at version %i is current: %s', (type, version, expected) => {
        const node = { type, version } as unknown as Parameters<
            typeof isCurrentVersion
        >[0];

        expect(isCurrentVersion(node)).toBe(expected);
    });
});
