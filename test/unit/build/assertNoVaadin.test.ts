import { describe, expect, it } from 'vitest';

// @ts-expect-error plain ESM helper without types
import { assertNoVaadin } from '../../../scripts/assertNoVaadin.mjs';

const metafile = (inputs: string[]) => ({
    inputs: Object.fromEntries(inputs.map((i) => [i, { bytes: 1 }])),
});

describe('assertNoVaadin', () => {
    it('passes when no @vaadin module is bundled', () => {
        expect(() =>
            assertNoVaadin(
                metafile(['src/editor.ts', 'node_modules/lit/index.js']),
            ),
        ).not.toThrow();
    });

    it('fails and names the offending modules', () => {
        expect(() =>
            assertNoVaadin(
                metafile([
                    'src/editor.ts',
                    'node_modules/.pnpm/@vaadin+select@25.0.0/node_modules/@vaadin/select/src/vaadin-select.js',
                ]),
            ),
        ).toThrow(/@vaadin\/select/);
    });

    it('fails for a package linked outside node_modules', () => {
        expect(() =>
            assertNoVaadin(metafile(['../node_modules/@vaadin/item/x.js'])),
        ).toThrow(/@vaadin/);
    });
});
