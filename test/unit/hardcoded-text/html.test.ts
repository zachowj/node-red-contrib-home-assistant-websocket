import { describe, expect, it } from 'vitest';

import { findHtmlText } from '../../../scripts/hardcoded-text/html.mjs';

const texts = (html: string) =>
    findHtmlText(html).map((found: { text: string }) => found.text);

describe('hardcoded text in node HTML', function () {
    it('finds visible text without data-i18n', function () {
        expect(
            texts(
                '<label><i class="fa"></i> Name</label><select><option value="a">All</option></select>',
            ),
        ).toEqual(['Name', 'All']);
    });

    it('accepts text that data-i18n replaces', function () {
        expect(
            texts(
                '<label data-i18n="a.b">Name</label><div data-i18n="[title]a.c;a.d"><b>Bold</b></div>',
            ),
        ).toEqual([]);
    });

    it('does not take an attribute translation for a text one', function () {
        expect(texts('<span data-i18n="[title]a.b">Name</span>')).toEqual([
            'Name',
        ]);
    });

    it('finds placeholders, labels and titles without their [attribute]', function () {
        expect(
            texts(
                '<input placeholder="Search" title="Tip" aria-label="Find"><ha-ws-text-field label="Name" data-i18n="a.b"></ha-ws-text-field><input type="button" value="Add">',
            ),
        ).toEqual(['Search', 'Tip', 'Find', 'Name', 'Add']);
    });

    it('accepts attributes that data-i18n sets', function () {
        expect(
            texts(
                '<input placeholder="Search" title="Tip" data-i18n="[placeholder]a.b;[title]a.c">',
            ),
        ).toEqual([]);
    });

    it('skips what has no letters, scripts, styles and comments', function () {
        expect(
            texts(
                '<input value="abc" placeholder="0"><span>&times; (1)</span><style>a{}</style><!-- note -->',
            ),
        ).toEqual([]);
    });
});
