import { expect, Page } from '@playwright/test';

import {
    done,
    expectTrayClosed,
    exportNode,
    openNode,
    test,
} from './helpers/editor';

const sizes = (page: Page) =>
    page.evaluate(() => {
        const box = (selector: string) =>
            document.querySelector(selector)!.getBoundingClientRect();
        const editor = '#node-input-template-editor';
        return {
            editor: box(editor).height,
            // Monaco's or Ace's own element, which only a resize() changes
            inner: box(`${editor} .monaco-editor, ${editor} .ace_content`)
                .height,
            // room left under the last row, past its margin
            unused:
                box('#dialog-form').bottom -
                box('#render-template-results-location').bottom -
                12,
        };
    });

test('the template editor fills the height the other rows leave', async ({
    editor,
}) => {
    await editor.setViewportSize({ width: 1280, height: 800 });
    await openNode(editor, 'render-template-global-store');
    // shorter, taller, too short for the rows, and back
    let previous = 0;
    for (const height of [900, 1300, 450, 900]) {
        await editor.setViewportSize({ width: 1280, height });
        const short = height === 450;
        await expect(async () => {
            const { editor: rows, inner, unused } = await sizes(editor);
            if (short) {
                expect(rows).toBe(150);
            } else {
                expect(rows).toBeGreaterThan(150);
                expect(rows).not.toBe(previous);
                expect(Math.abs(unused), `at ${height}: ${rows}`).toBeLessThan(
                    2,
                );
            }
            expect(Math.abs(rows - inner)).toBeLessThan(3);
        }).toPass();
        previous = (await sizes(editor)).editor;
    }
});

test('another tray is laid out as before', async ({ editor }) => {
    await openNode(editor, 'sentence-list');
    await expect(editor.locator('#dialog-form')).toHaveCSS('display', 'block');
});

const typeInTemplate = async (page: Page, text: string) => {
    const code = page.locator('#node-input-template-editor');
    await code.locator('.view-lines, .ace_content').click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText(text);
};

test('Done keeps what is typed in the template editor', async ({ editor }) => {
    await openNode(editor, 'render-template-locations');
    await typeInTemplate(editor, 'typed in the editor');
    await done(editor);

    expect(await exportNode(editor, 'render-template-locations')).toMatchObject(
        {
            template: 'typed in the editor',
        },
    );
});

test('Cancel discards what is typed in the template editor', async ({
    editor,
}) => {
    await openNode(editor, 'render-template-locations');
    await typeInTemplate(editor, 'discarded in the editor');
    await editor.locator('#node-dialog-cancel').dispatchEvent('click');
    await expectTrayClosed(editor);

    expect(await exportNode(editor, 'render-template-locations')).toMatchObject(
        {
            template: '{{ states("sun.sun") }}',
        },
    );
});
