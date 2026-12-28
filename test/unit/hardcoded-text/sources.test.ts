import { beforeAll, describe, expect, it } from 'vitest';

import { EXCEPTIONS } from '../../../scripts/hardcoded-text/exceptions.mjs';
import { covers } from '../../../scripts/hardcoded-text/rule.mjs';
import { findHardcodedText } from '../../../scripts/hardcoded-text/scan.mjs';

type Found = { file: string; text: string };

const listed = EXCEPTIONS as {
    file?: string;
    text?: string;
    pattern?: RegExp;
}[];

describe('hardcoded editor text', function () {
    let found: Found[];

    beforeAll(async () => {
        found = await findHardcodedText();
    }, 60_000);

    it('is in neither the node HTML nor the editor code', function () {
        const unlisted = found
            .filter(
                ({ file, text }) =>
                    !listed.some((entry) => covers(entry, file, text)),
            )
            .map(({ file, text }) => `${file}: ${text}`);

        expect(unlisted, 'use a locale.json string').toEqual([]);
    });

    it('is still there for every exception', function () {
        const stale = listed.filter(
            (entry) =>
                !found.some(({ file, text }) => covers(entry, file, text)),
        );

        expect(stale, 'delete the entry').toEqual([]);
    });

    it('has a reason for every exception', function () {
        expect(EXCEPTIONS.filter((entry) => !entry.reason)).toEqual([]);
    });
});
