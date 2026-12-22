import * as cheerio from 'cheerio';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

// @ts-expect-error plain ESM module shared with build.mjs
import { replaceDocsOnlyExamples } from '../../../scripts/help-example-links.mjs';

const PAGE_URL = 'https://example.test/node/text.html';

function render(html: string): string {
    const $ = cheerio.load(html, {}, false);
    replaceDocsOnlyExamples($, PAGE_URL);
    return $.html();
}

describe('replaceDocsOnlyExamples', () => {
    it('turns a docs-only block with an example flow into a docs site link', () => {
        const html = render(
            '<h2>Examples</h2><docsonly><h4>Usage example</h4><p><img src="a.png"></p><exampleflow path="node/text/text_usage.json"></exampleflow></docsonly>',
        );

        expect(html).toContain(
            '<a href="https://example.test/node/text.html#examples" rel="noopener noreferrer">View example on the docs site</a>',
        );
        expect(html).not.toContain('<exampleflow');
        expect(html).not.toContain('Usage example');
        expect(html).not.toContain('a.png');
    });

    it('adds one link even when the block holds several example flows', () => {
        const html = render(
            '<docsonly><exampleflow path="a.json">text<exampleflow path="b.json"></exampleflow></exampleflow></docsonly>',
        );

        expect(html.match(/View example on the docs site/g)).toHaveLength(1);
    });

    it('leaves docs-only blocks without an example flow for the later removal', () => {
        const html = render('<docsonly><p>docs text</p></docsonly>');

        expect(html).toContain('<docsonly><p>docs text</p></docsonly>');
    });
});

describe('docs pages with an example flow', () => {
    // The help panel link points at `#examples`, the id of this heading
    it('have an "## Examples" heading for the help panel link', () => {
        const dir = join(__dirname, '../../../docs/node');
        const pages = readdirSync(dir).filter((file) => file.endsWith('.md'));
        const withFlow = pages.filter((file) =>
            readFileSync(join(dir, file), 'utf8').includes('<ExampleFlow'),
        );

        expect(withFlow.length).toBeGreaterThan(0);
        for (const file of withFlow) {
            expect(
                readFileSync(join(dir, file), 'utf8'),
                `${file} needs an "## Examples" heading`,
            ).toMatch(/^## Examples\s*$/m);
        }
    });
});
