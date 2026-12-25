import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { includeSnippets } from '../../scripts/include-snippets.mjs';

describe('includeSnippets', () => {
    let dir: string;

    beforeAll(async () => {
        dir = await mkdtemp(path.join(tmpdir(), 'snippets-'));
        await mkdir(path.join(dir, 'node'));
        await writeFile(path.join(dir, 'node/one.md'), '### One\n\nCost: $&\n');
        await writeFile(path.join(dir, 'node/two.md'), '### Two\n');
    });

    afterAll(async () => {
        await rm(dir, { recursive: true, force: true });
    });

    it('replaces each include comment with the text of its snippet', async () => {
        const markdown = [
            '# Page',
            '<!-- @include: @snippets/node/one.md -->',
            'between',
            '<!-- @include: @snippets/node/two.md -->',
        ].join('\n');

        await expect(includeSnippets(markdown, dir)).resolves.toBe(
            '# Page\n### One\n\nCost: $&\n\nbetween\n### Two\n',
        );
    });

    it('rejects an include of a snippet that does not exist', async () => {
        await expect(
            includeSnippets('<!-- @include: @snippets/node/no.md -->', dir),
        ).rejects.toThrow('no.md');
    });
});
