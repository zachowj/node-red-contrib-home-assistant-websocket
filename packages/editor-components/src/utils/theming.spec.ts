import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('..', import.meta.url));

const sources = readdirSync(SRC, { recursive: true, encoding: 'utf-8' }).filter(
    (file) =>
        file.endsWith('.ts') &&
        !/\.(spec|stories)\.ts$/.test(file) &&
        !file.startsWith('test-helpers'),
);

// `var(--red-ui-…)` that isn't the fallback of a `var(--nrwc-…)`
const DIRECT_READ = /(?<!var\(\s*--nrwc-[\w-]+,\s*)var\(\s*--red-ui-[\w-]+/g;

describe('theming', () => {
    it('reads Node-RED tokens only as the fallback of a --nrwc-* one', () => {
        const direct = sources.flatMap((file) =>
            [
                ...readFileSync(join(SRC, file), 'utf-8').matchAll(DIRECT_READ),
            ].map(([match]) => `${file}: ${match.replace(/\s+/g, '')}`),
        );

        expect(direct).toEqual([]);
    });
});
