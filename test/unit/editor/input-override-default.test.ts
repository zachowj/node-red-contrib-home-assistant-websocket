// @vitest-environment jsdom
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe.each(['sensor', 'binary-sensor'])('%s editor', function (node) {
    beforeAll(function () {
        vi.stubGlobal('RED', {
            _: (key: string) => key,
            settings: { get: () => 0 },
        });
    });

    afterAll(function () {
        vi.unstubAllGlobals();
    });

    it('blocks input overrides on a new node', async function () {
        const { default: editor } = await import(
            `../../../src/nodes/${node}/editor.ts`
        );

        expect(editor.defaults.inputOverride.value).toBe('block');
    });
});
