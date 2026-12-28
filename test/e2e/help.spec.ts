import { expect } from '@playwright/test';

import { loadEditor, test } from './helpers/editor';

declare const RED: any;

test('a badge in the help panel is styled', async ({ page }) => {
    await loadEditor(page);
    await page.evaluate(() => RED.sidebar.help.show('api-call-service'));

    const badge = page
        .locator('.red-ui-help .home-assistant-badge', { hasText: 'required' })
        .first();

    await expect(badge).toBeVisible();
    await expect(badge).toHaveCSS('background-color', 'rgb(66, 185, 131)');
    await expect(badge).toHaveCSS('color', 'rgb(255, 255, 255)');
});
