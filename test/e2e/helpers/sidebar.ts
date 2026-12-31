import type { Locator, Page } from '@playwright/test';

declare const RED: any;

type Section = 'Server' | 'Entity' | 'Device' | 'Issues';

/** Shows the Home Assistant sidebar tab, which lists the current configs. */
export async function openSidebar(page: Page): Promise<void> {
    await page.evaluate(() => RED.sidebar.show('ha_sidebar'));
}

// The sidebar, its toolbar and the header, by what a user sees. The selectors
// below stand in where the markup has no role or accessible name to go by.
export const sidebar = (page: Page) => {
    const section = (name: Section) =>
        page
            .locator('ha-ws-sidebar-panel ha-ws-accordion-item')
            .filter({ has: page.getByText(name, { exact: true }) });

    return {
        section,
        toggle: (name: Section) =>
            section(name).getByText(name, { exact: true }).click(),
        /** The list rows a section shows; none while it is closed */
        rows: (name: Section) => section(name).getByRole('listitem'),
        row: (name: Section, label: string) =>
            section(name)
                .getByRole('listitem')
                .filter({ has: page.getByText(label, { exact: true }) }),
        typeFilter: section('Entity').getByRole('combobox'),
        showHidden: section('Issues').getByRole('checkbox', {
            name: /^Show hidden \(\d+\)$/,
        }),
        /** The flow headings of the issue list */
        flowHeadings: section('Issues').getByRole('heading'),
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
