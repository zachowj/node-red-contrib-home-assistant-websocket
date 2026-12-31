import type { Locator, Page } from '@playwright/test';

declare const RED: any;

/** Shows the Home Assistant sidebar tab. */
export async function openSidebar(page: Page): Promise<void> {
    await page.evaluate(() => RED.sidebar.show('ha_sidebar'));
}

// The sidebar, its toolbar and the header, by what a user sees. The selectors
// below stand in where the markup has no role or accessible name to go by.
export const sidebar = (page: Page) => {
    const servers = page.locator('ha-ws-server-status-list');
    const issues = page.locator('ha-ws-issue-list');

    return {
        /** The status blocks, one per server */
        servers: servers.getByRole('button'),
        server: (name: string) =>
            servers
                .getByRole('button')
                .filter({ has: page.getByText(name, { exact: true }) }),
        noServer: servers.getByText('No server configured'),
        issueList: issues,
        /** An issue list row */
        row: (label: string) =>
            issues
                .getByRole('listitem')
                .filter({ has: page.getByText(label, { exact: true }) }),
        showHidden: issues.getByRole('checkbox', {
            name: /^Show hidden \(\d+\)$/,
        }),
        heading: issues.getByRole('heading', { level: 2 }),
        /** The flow headings of the issue list */
        flowHeadings: issues.getByRole('heading', { level: 3 }),
        storageButton: page.locator('#home-assistant-storage-button'),
        diagnosticsButton: page.locator('#home-assistant-diagnostics-button'),
        /** The issue count in the header */
        issueCount: page.getByRole('button', {
            name: 'Home Assistant nodes with issues',
        }),
    };
};

/** The buttons of an issue's row. */
export const issueButtons = (row: Locator) => ({
    edit: row.getByRole('button', { name: 'Open Editor' }),
    /** The node's name */
    find: row.getByRole('button', { name: 'Find in Workspace' }),
    hide: row.getByRole('button', { name: /^(Hide|Show):/ }),
});
