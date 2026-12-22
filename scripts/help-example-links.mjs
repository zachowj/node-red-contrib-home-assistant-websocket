// Help panel counterpart of the docs site's ExampleFlow component: the panel
// can't draw a flow, so a docs-only block that holds example flows becomes a
// single link to the docs page's examples section.

/**
 * @param {import('cheerio').CheerioAPI} $
 * @param {string} pageUrl docs site URL of the node's page
 */
export function replaceDocsOnlyExamples($, pageUrl) {
    $('docs-only, docsonly').each((i, item) => {
        const $item = $(item);
        if ($item.find('example-flow, exampleflow').length === 0) return;

        $item.replaceWith(
            `<p><a href="${pageUrl}#examples" rel="noopener noreferrer">View example on the docs site</a></p>`,
        );
    });
}
