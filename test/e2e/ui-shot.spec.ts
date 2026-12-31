import type { Locator } from '@playwright/test';
import fs from 'fs';
import path from 'path';

import * as editorHelpers from './helpers/editor';
import * as sidebarHelpers from './helpers/sidebar';

// Not a check: `pnpm ui-shot` runs this to save PNGs of whatever a script sets
// up, so an agent can look at a layout. Skipped in the suite.
const script = process.env.UI_SHOT;
const dark = process.env.UI_SHOT_DARK === '1';
const outDir = path.resolve(__dirname, '../../test-results/ui-shots');

const { test } = editorHelpers;

test('ui shot', async ({ page }) => {
    test.skip(!script, 'run through `pnpm ui-shot <script>`');
    // the editor's appearance setting follows the OS by default
    if (dark) await page.emulateMedia({ colorScheme: 'dark' });
    // So that the script can use `publishIssues` and the other comms helpers
    await editorHelpers.recordComms(page);
    await editorHelpers.loadEditor(page);
    // Both take room from what a script is after
    await page
        .getByRole('button', { name: 'Ignore for now' })
        .click({ timeout: 5000 })
        .catch(() => {});
    await page.evaluate(() => (window as any).RED.sidebar.removeTab('debug'));
    fs.mkdirSync(outDir, { recursive: true });
    const shot = async (name: string, element?: Locator) => {
        const file = path.join(outDir, `${name}${dark ? '-dark' : ''}.png`);
        await (element ?? page).screenshot({ path: file });
        console.log(file);
    };
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- the path is only known now
    const { default: run } = require(path.resolve(script!));
    await run({ page, shot, ...editorHelpers, ...sidebarHelpers });
});
