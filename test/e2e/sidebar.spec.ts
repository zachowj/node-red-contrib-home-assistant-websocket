import { expect, Page } from '@playwright/test';

import { SERVER_ID } from './env';
import {
    expectTrayClosed,
    exportNode,
    libDialog,
    loadEditor,
    publishIssues,
    recordComms,
    type SeedIssue,
    test,
    watchErrors,
} from './helpers/editor';
import { issueButtons, openSidebar, sidebar } from './helpers/sidebar';

declare const RED: any;

const STORAGE_TITLE = 'Home Assistant Context storage';
const DIAGNOSTICS_TITLE = 'Environment data';
const UPGRADE_TITLE = 'Update Home Assistant Nodes';

/** What the server tells about its context stores. */
const storeInfo = (selectedStore = 'memory') => ({
    stores: ['memory', 'file'],
    selectedStore,
    defaultStore: 'memory',
    ready: true,
    failed: false,
    legacyImported: false,
    migrationNotificationPending: false,
    migrationPending: false,
    persistenceConfirmed: true,
    persistentStores: ['file'],
    acknowledgedStores: [],
    confirmableStores: [],
});

// One Node-RED serves every test, so none of them may save to it. It also
// keeps the startup notice about storage off the page.
test.beforeEach(async ({ page }) => {
    let selectedStore: string | undefined;
    await page.route('**/homeassistant/storage', (route) => {
        if (route.request().method() === 'POST') {
            selectedStore = route.request().postDataJSON().store;
        }
        return route.fulfill({ json: storeInfo(selectedStore) });
    });
});

/** Imports nodes onto a flow; config nodes go with any flow. */
const importNodes = (page: Page, flow: string, nodes: object[]) =>
    page.evaluate(
        ({ flow, nodes }) => {
            RED.workspaces.show(flow);
            RED.nodes.import(nodes, { generateIds: false });
        },
        { flow, nodes },
    );

/** The node is on the open flow and scrolled into view. */
async function expectRevealed(page: Page, flow: string, id: string) {
    await expect
        .poll(() => page.evaluate(() => RED.workspaces.active()))
        .toBe(flow);
    await expect(
        page.locator(`#red-ui-workspace-chart [id="${id}"]`),
    ).toBeInViewport();
}

test.describe('sidebar lists', () => {
    test('show the configs, sorted, with their use counts', async ({
        editor,
    }) => {
        await importNodes(editor, 'flow-switch', [
            { id: 'garage', type: 'ha-device-config', name: 'Garage' },
            { id: 'attic', type: 'ha-device-config', name: 'Attic' },
            ...['one', 'two'].map((id) => ({
                id,
                type: 'ha-entity-config',
                name: id,
                version: 7,
                server: SERVER_ID,
                deviceConfig: 'garage',
                entityType: 'switch',
                haConfig: [],
            })),
        ]);
        const { row, rows, toggle } = sidebar(editor);
        await openSidebar(editor);
        for (const name of ['Server', 'Entity', 'Device', 'Issues'] as const) {
            await expect(rows(name)).toHaveCount(0);
        }

        // Opening a section leaves the others as they are
        await toggle('Server');
        await toggle('Device');
        await expect(rows('Server')).toHaveText([
            /^\s*Home Assistant\s*\d+\s*$/,
            /^\s*Other server\s*1\s*$/,
            /^\s*Round-trip Home Assistant\s*0\s*$/,
        ]);
        await expect(rows('Device')).toHaveText([
            /^\s*Attic\s*0\s*$/,
            /^\s*Garage\s*2\s*$/,
            /^\s*Round-trip device\s*0\s*$/,
        ]);

        await toggle('Server');
        await expect(rows('Server')).toHaveCount(0);
        await expect(row('Device', 'Garage')).toBeVisible();
    });

    test('open a config from its name', async ({ editor }) => {
        const { row, toggle } = sidebar(editor);
        await openSidebar(editor);
        await toggle('Entity');
        await row('Entity', 'Options config')
            .getByText('Options config')
            .click();
        await expect(
            editor.locator('#node-config-input-name input'),
        ).toHaveValue('Options config');
    });

    test('search for the users of a config from its count', async ({
        editor,
    }) => {
        const { row, toggle } = sidebar(editor);
        await openSidebar(editor);
        await toggle('Entity');
        await row('Entity', 'Options config')
            .getByText('1', { exact: true })
            .click();
        await expect(
            editor.getByRole('textbox', { name: 'search your flows' }),
        ).toHaveValue('select-options');
    });

    test('filter the entity configs by type', async ({ editor }) => {
        const { row, toggle, typeFilter } = sidebar(editor);
        await openSidebar(editor);
        await toggle('Entity');
        const sensor = row('Entity', 'sensor-entity name');
        const binarySensor = row('Entity', 'binary-sensor-entity name');
        const button = row('Entity', 'button-entity name');

        await typeFilter.selectOption('sensor');
        await expect(sensor).toBeVisible();
        await expect(binarySensor).toBeHidden();
        await expect(button).toBeHidden();

        await typeFilter.selectOption('button');
        await expect(sensor).toBeHidden();
        await expect(button).toBeVisible();

        // The first choice is all types
        await typeFilter.selectOption({ index: 0 });
        await expect(sensor).toBeVisible();
        await expect(binarySensor).toBeVisible();
        await expect(button).toBeVisible();
    });
});

test.describe('open sidebar lists', () => {
    const DEVICE = { type: 'ha-device-config', z: '' };
    const entity = (id: string, entityType: string) => ({
        id,
        type: 'ha-entity-config',
        name: id,
        version: 7,
        server: SERVER_ID,
        deviceConfig: '',
        entityType,
        haConfig: [],
    });

    test('follow a config that is added, renamed, deleted and restored', async ({
        editor,
    }) => {
        const { row, toggle } = sidebar(editor);
        await openSidebar(editor);
        await toggle('Device');
        await importNodes(editor, 'flow-switch', [
            { ...DEVICE, id: 'garage', name: 'Garage' },
        ]);
        await expect(row('Device', 'Garage')).toBeVisible();

        await row('Device', 'Garage').getByText('Garage').click();
        await editor.locator('#node-config-input-name input').fill('Shed');
        await editor.locator('#node-config-dialog-ok').click();
        await expect(row('Device', 'Shed')).toBeVisible();
        await expect(row('Device', 'Garage')).toHaveCount(0);

        await row('Device', 'Shed').getByText('Shed').click();
        await editor
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await expect(row('Device', 'Shed')).toHaveCount(0);

        await editor.evaluate(() => RED.actions.invoke('core:undo'));
        await expect(row('Device', 'Shed')).toBeVisible();
        await editor.evaluate(() => RED.actions.invoke('core:undo'));
        await expect(row('Device', 'Garage')).toBeVisible();
    });

    test('follow the use count', async ({ editor }) => {
        const { row, toggle } = sidebar(editor);
        await openSidebar(editor);
        await toggle('Device');
        await importNodes(editor, 'flow-switch', [
            { ...DEVICE, id: 'garage', name: 'Garage' },
        ]);
        const count = row('Device', 'Garage').getByRole('button').last();
        await expect(count).toHaveText('0');
        await importNodes(editor, 'flow-switch', [
            { ...entity('one', 'switch'), deviceConfig: 'garage' },
        ]);
        await expect(count).toHaveText('1');
        await editor.evaluate(() => RED.nodes.remove('one'));
        await expect(count).toHaveText('0');
    });

    test('keep the filter while it has configs, and the open sections', async ({
        editor,
    }) => {
        const { row, rows, toggle, typeFilter } = sidebar(editor);
        await openSidebar(editor);
        await toggle('Entity');
        await toggle('Device');
        const all = await rows('Entity').count();
        await importNodes(editor, 'flow-switch', [entity('odd', 'odd')]);
        await typeFilter.selectOption('odd');
        await expect(rows('Entity')).toHaveCount(1);

        await importNodes(editor, 'flow-switch', [
            entity('odd 2', 'odd'),
            entity('plain', 'switch'),
            { ...DEVICE, id: 'garage', name: 'Garage' },
        ]);
        await expect(rows('Entity')).toHaveCount(2);
        await expect(row('Device', 'Garage')).toBeVisible();
        await expect(rows('Server')).toHaveCount(0);
        await expect(typeFilter).toHaveValue('odd');

        await editor.evaluate(() => {
            RED.nodes.remove('odd');
            RED.nodes.remove('odd 2');
        });
        await expect(rows('Entity')).toHaveCount(all + 1);
        await expect(typeFilter).toHaveValue('');
    });

    test('keep the filter through a delete and an undo of the last config of another type', async ({
        editor,
    }) => {
        // Without the fixtures' configs, two types are left
        await editor.evaluate(
            (nodes) => {
                RED.nodes.clear();
                RED.nodes.import(nodes, { generateIds: false });
            },
            [entity('lamp', 'switch'), entity('door', 'sensor')],
        );
        const { row, rows, toggle, typeFilter } = sidebar(editor);
        await openSidebar(editor);
        await toggle('Entity');
        await expect(rows('Entity')).toHaveCount(2);
        // An undo brings back only what was deleted from its editor
        await row('Entity', 'door').getByText('door').click();
        await typeFilter.selectOption('switch');
        await editor
            .getByRole('button', { name: 'Delete', exact: true })
            .click();
        await expect(typeFilter.getByRole('option')).toHaveCount(2);
        await expect(typeFilter).toHaveValue('switch');
        await expect(rows('Entity')).toHaveCount(1);
        await expect(row('Entity', 'lamp')).toBeVisible();

        await editor.evaluate(() => RED.actions.invoke('core:undo'));
        await expect(typeFilter.getByRole('option')).toHaveCount(3);
        await expect(typeFilter).toHaveValue('switch');
        await expect(rows('Entity')).toHaveCount(1);

        await typeFilter.selectOption('');
        await expect(rows('Entity')).toHaveCount(2);
    });

    test('are empty after the workspace is cleared', async ({ editor }) => {
        const { row, rows, toggle } = sidebar(editor);
        await openSidebar(editor);
        await toggle('Server');
        await expect(row('Server', 'Home Assistant')).toBeVisible();
        await editor.evaluate(() => RED.nodes.clear());
        await expect(rows('Server')).toHaveCount(0);
    });
});

test.describe('sidebar issues', () => {
    const nodeIssue = (type: string, message: string, hidden = false) => ({
        type,
        message,
        hidden,
    });
    /** The published list with every issue hidden, or shown */
    const setHidden = (issues: SeedIssue[], hidden: boolean) =>
        issues.map((node) => ({
            ...node,
            issues: node.issues.map((issue) => ({ ...issue, hidden })),
        }));
    const ISSUES = [
        {
            nodeId: 'action-default',
            issues: [
                nodeIssue('entityId', 'Entity light.gone'),
                nodeIssue('areaId', 'Area attic'),
                nodeIssue('entityId', 'Entity light.lost'),
            ],
        },
        // Below the fold of another flow
        {
            nodeId: 'events-state-tree',
            issues: [nodeIssue('labelId', 'Label x')],
        },
        { nodeId: 'tag-lists', issues: [nodeIssue('tagId', 'Tag old', true)] },
    ];

    // The background of what is hidden
    const GREY = 'rgb(240, 240, 240)';
    // The buttons of the default node's two types
    const HIDE_ENTITIES = 'Hide: default, Entity light.gone';
    const HIDE_AREA = 'Hide: default, Area attic';
    /** The published list with the default node's entities hidden */
    const ENTITIES_HIDDEN = [
        {
            ...ISSUES[0],
            issues: ISSUES[0].issues.map((issue) => ({
                ...issue,
                hidden: issue.type === 'entityId',
            })),
        },
        ...ISSUES.slice(1),
    ];

    async function openIssues(page: Page) {
        const view = sidebar(page);
        await publishIssues(page, ISSUES);
        await openSidebar(page);
        await view.toggle('Issues');
        const issue = (name: string) => view.row('Issues', name);
        return { ...view, issue };
    }

    /** As `openIssues`, with what is hidden listed too */
    async function openAllIssues(page: Page) {
        const view = await openIssues(page);
        await view.showHidden.check();
        return view;
    }

    test('are grouped under their flows, in tab order', async ({ editor }) => {
        const { section, flowHeadings } = sidebar(editor);
        const flowNames = (ids: string[]) =>
            editor.evaluate(
                (ids) => ids.map((id) => RED.nodes.workspace(id).label),
                ids,
            );
        await importNodes(editor, 'flow-action', [
            {
                id: 'lone-config',
                type: 'ha-entity-config',
                name: 'Lone config',
                version: 7,
                server: SERVER_ID,
                deviceConfig: '',
                entityType: 'switch',
                haConfig: [],
            },
        ]);
        // Published against the tab order
        await publishIssues(editor, [
            {
                nodeId: 'lone-config',
                issues: [nodeIssue('tagId', 'Config x')],
            },
            ...ISSUES.slice(0, 2).reverse(),
        ]);
        await openSidebar(editor);
        await sidebar(editor).toggle('Issues');

        const [order, eventsState, action] = await Promise.all([
            editor.evaluate(() => RED.nodes.getWorkspaceOrder() as string[]),
            flowNames(['flow-events-state']),
            flowNames(['flow-action']),
        ]);
        const inTabOrder = [
            ['flow-events-state', eventsState[0]],
            ['flow-action', action[0]],
        ].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
        const names = inTabOrder.map(([, name]) => name);
        await expect(flowHeadings).toHaveText([...names, 'Global']);
        await expect(section('Issues').locator('.name')).toHaveText([
            ...inTabOrder.map(([id]) =>
                id === 'flow-action' ? 'default' : 'condition tree',
            ),
            'Lone config',
        ]);
        // Moving a tab moves its heading
        await editor.evaluate(
            (order) => {
                RED.workspaces.order(order);
            },
            [...order].reverse(),
        );
        await expect(flowHeadings).toHaveText([
            ...[...names].reverse(),
            'Global',
        ]);
    });

    test('are listed with their messages', async ({ editor }) => {
        const { issue, section } = await openIssues(editor);
        await expect(issue('default').getByRole('listitem')).toHaveText([
            'Entity light.gone',
            'Entity light.lost',
            'Area attic',
        ]);
        await expect(issue('condition tree').getByRole('listitem')).toHaveText([
            'Label x',
        ]);

        await publishIssues(editor, []);
        await expect(section('Issues')).toContainText('No issues found');
        await expect(issue('default')).toHaveCount(0);
    });

    test('have a button per type on their node', async ({ editor }) => {
        const { issue } = await openIssues(editor);
        const buttons = issue('default').getByRole('button');
        await expect(buttons).toHaveCount(4);
        await expect(buttons.nth(2)).toHaveAccessibleName(HIDE_ENTITIES);
        await expect(buttons.nth(3)).toHaveAccessibleName(HIDE_AREA);
    });

    test('leave the other types listed when one is hidden', async ({
        editor,
    }) => {
        const { issue, showHidden } = await openAllIssues(editor);
        const node = issue('default');
        await publishIssues(editor, ENTITIES_HIDDEN);
        await expect(
            node.getByRole('button', {
                name: 'Show: default, Entity light.gone',
            }),
        ).toBeVisible();
        await expect(
            node.getByRole('button', { name: HIDE_AREA }),
        ).toBeVisible();
        await expect(node.getByRole('listitem')).toHaveCount(3);
        // The hidden group is greyed, and the header isn't
        const groups = node.locator('.group');
        const header = node.locator('.row');
        await expect(groups.first()).toHaveCSS('background-color', GREY);
        await expect(groups.first().getByRole('list')).toHaveCSS(
            'opacity',
            '0.6',
        );
        await expect(groups.last()).not.toHaveCSS('background-color', GREY);
        await expect(header).not.toHaveCSS('background-color', GREY);
        // Partly hidden, the node still counts
        await expect(sidebar(editor).issueCount).toHaveText(/^\s*2\s*$/);

        await showHidden.uncheck();
        await expect(node.getByRole('listitem')).toHaveText(['Area attic']);
        await expect(node.getByRole('button')).toHaveCount(3);

        // With every group hidden the header is greyed too
        await showHidden.check();
        await publishIssues(editor, setHidden(ISSUES, true));
        await expect(header).toHaveCSS('background-color', GREY);
        await expect(groups.last()).toHaveCSS('background-color', GREY);
    });

    test('are listed by id when their node is gone', async ({ editor }) => {
        const { issue } = await openIssues(editor);
        await publishIssues(editor, [
            { nodeId: 'gone', issues: [nodeIssue('tagId', 'Tag old')] },
            ...ISSUES,
        ]);
        await expect(issue('gone').getByRole('listitem')).toHaveText([
            'Tag old',
        ]);
        const { edit, find, hide } = issueButtons(issue('gone'));
        await expect(hide).toHaveCount(1);
        await expect(edit).toBeDisabled();
        await expect(find).toBeDisabled();
        await expect(hide).toBeEnabled();
        await expect(issueButtons(issue('default')).edit).toBeEnabled();
    });

    test('follow the name of their node', async ({ editor }) => {
        const { issue } = await openIssues(editor);
        await issueButtons(issue('default')).edit.click();
        await editor.locator('#node-input-name input').fill('Renamed');
        await editor.locator('#node-dialog-ok').click();
        await expect(issue('Renamed')).toBeVisible();
        await expect(issue('default')).toHaveCount(0);

        await editor.evaluate(() => RED.nodes.remove('action-default'));
        await expect(issue('action-default')).toBeVisible();
    });

    test('can be edited and found again when an undo brings their node back', async ({
        editor,
    }) => {
        const { issue } = await openIssues(editor);
        await issueButtons(issue('default')).edit.click();
        await editor.locator('#node-dialog-delete').click();
        await expectTrayClosed(editor);
        const gone = issueButtons(issue('action-default'));
        await expect(gone.edit).toBeDisabled();
        await expect(gone.find).toBeDisabled();

        await editor.evaluate(() => RED.actions.invoke('core:undo'));
        const { edit, find } = issueButtons(issue('default'));
        await expect(find).toBeEnabled();
        await edit.click();
        await expect(editor.locator('#node-input-name input')).toHaveValue(
            'default',
        );
    });

    test('reveal their node', async ({ editor }) => {
        const { issue } = await openIssues(editor);
        await issue('condition tree')
            .getByText('condition tree', { exact: true })
            .click();
        await expectRevealed(editor, 'flow-events-state', 'events-state-tree');
    });

    test('open the editor of their node', async ({ editor }) => {
        const { issue } = await openIssues(editor);
        await issueButtons(issue('default')).edit.click();
        await expect(editor.locator('#node-input-name input')).toHaveValue(
            'default',
        );
        await editor.locator('#node-dialog-cancel').click();
        await expectTrayClosed(editor);
    });

    test('hide and show with the checkbox', async ({ editor }) => {
        const { issue, showHidden } = await openIssues(editor);
        await expect(showHidden).not.toBeChecked();
        await expect(issue('tag-lists')).toBeHidden();
        await expect(issue('default')).toBeVisible();

        await showHidden.check();
        await expect(issue('tag-lists')).toBeVisible();
        await showHidden.uncheck();
        await expect(issue('tag-lists')).toBeHidden();

        await publishIssues(editor, ISSUES.slice(0, 2));
        await expect(showHidden).toHaveCount(0);
    });

    test('can be hidden', async ({ editor }) => {
        await editor.route('**/homeassistant/issues/hidden', (route) =>
            route.fulfill({ json: {} }),
        );
        const { issue, showHidden } = await openIssues(editor);
        const request = editor.waitForRequest('**/homeassistant/issues/hidden');
        await issue('default').getByRole('button', { name: HIDE_AREA }).click();
        expect((await request).method()).toBe('POST');
        expect((await request).postDataJSON()).toEqual({
            node: 'action-default',
            type: 'areaId',
            hidden: true,
        });
        await expect(
            editor.getByText('Issue on node action-default hidden'),
        ).toBeVisible();

        // The server then sends the list again. The checkbox keeps its state
        await publishIssues(editor, setHidden(ISSUES, true));
        await expect(issue('default')).toBeHidden();
        await showHidden.check();
        await expect(issue('default')).toBeVisible();
    });

    test('can be shown again', async ({ editor }) => {
        let status = 500;
        await editor.route('**/homeassistant/issues/hidden', (route) =>
            route.fulfill({ status, json: {} }),
        );
        const { issue } = await openAllIssues(editor);
        const { hide } = issueButtons(issue('tag-lists'));
        await expect(hide).toHaveAccessibleName('Show: tag-lists, Tag old');
        await hide.click();
        await expect(
            editor.getByText('Failed to show an issue on node tag-lists'),
        ).toBeVisible();

        status = 200;
        await hide.click();
        await expect(
            editor.getByText('Issue on node tag-lists shown again'),
        ).toBeVisible();
        // Until the server sends the list, it is what it was
        await expect(hide).toHaveAccessibleName('Show: tag-lists, Tag old');
        await publishIssues(editor, setHidden(ISSUES, false));
        await expect(hide).toHaveAccessibleName('Hide: tag-lists, Tag old');
    });

    for (const [name, status, message] of [
        [
            'the server fails',
            500,
            'Failed to hide an issue on node action-default',
        ],
        ['there is no response', 0, 'No response from server'],
        ['the request is refused', 403, 'Unexpected error (403)'],
    ] as const) {
        test(`stay listed when ${name}`, async ({ editor }) => {
            await editor.route('**/homeassistant/issues/hidden', (route) =>
                status ? route.fulfill({ status }) : route.abort(),
            );
            const { issue } = await openIssues(editor);
            await issue('default')
                .getByRole('button', { name: HIDE_AREA })
                .click();
            await expect(editor.getByText(message)).toBeVisible();
            await expect(issue('default')).toBeVisible();
        });
    }

    test('dismiss an upgrade notice on its own', async ({ editor }) => {
        await editor.route('**/homeassistant/issues/notices/dismiss', (route) =>
            route.fulfill({ json: {} }),
        );
        const { issue } = await openIssues(editor);
        const notice = {
            id: 'conditions',
            message: 'This node may behave differently.',
        };
        // Hiding a node's issues keeps its notice
        await publishIssues(editor, [
            { ...ISSUES[2], notices: [notice] },
            { ...ISSUES[0], notices: [notice] },
        ]);
        const tag = issue('tag-lists');
        await expect(tag.getByRole('listitem')).toHaveText([
            /This node may behave differently\.\s*Breaking changes/,
        ]);
        await expect(
            tag.getByRole('link', { name: 'Breaking changes' }),
        ).toHaveAttribute('href', /help\/breaking-changes\.html$/);

        const request = editor.waitForRequest(
            '**/homeassistant/issues/notices/dismiss',
        );
        await issue('default')
            .getByRole('button', { name: 'Dismiss upgrade notice' })
            .click();
        expect((await request).postDataJSON()).toEqual({
            node: 'action-default',
            notice: 'conditions',
        });
    });

    test('are counted in the header, which opens the list', async ({
        editor,
    }) => {
        const { issueCount, row } = sidebar(editor);
        const listed = row('Issues', 'default');
        await publishIssues(editor, ISSUES);
        // A node whose issues are all hidden doesn't count
        await expect(issueCount).toHaveText(/^\s*2\s*$/);

        await issueCount.click();
        await expect(listed).toBeVisible();
        // A second click leaves the section open
        await issueCount.click();
        await expect(listed).toBeVisible();

        await publishIssues(editor, setHidden(ISSUES, true));
        await expect(issueCount).toBeHidden();
        await publishIssues(editor, ENTITIES_HIDDEN.slice(0, 1));
        await expect(issueCount).toHaveText(/^\s*1\s*$/);
        await publishIssues(editor, []);
        await expect(issueCount).toBeHidden();
    });
});

test.describe('diagnostics dialog', () => {
    test('shows the data, copies it and closes', async ({
        editor,
        context,
    }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await openSidebar(editor);
        await sidebar(editor).diagnosticsButton.click();
        const diagnostics = libDialog(editor, DIAGNOSTICS_TITLE);
        const data = diagnostics.getByRole('textbox');
        await expect(data).toHaveValue(/Node-RED version: \d/);
        const text = await data.inputValue();
        await diagnostics
            .getByRole('button', { name: 'Copy to clipboard' })
            .click();
        await expect(diagnostics).toBeHidden();
        await expect(editor.getByText('Copied!')).toBeVisible();
        expect(
            await editor.evaluate(() => navigator.clipboard.readText()),
        ).toBe(text);

        await sidebar(editor).diagnosticsButton.click();
        await diagnostics.getByRole('button', { name: 'Close' }).click();
        await expect(diagnostics).toBeHidden();
    });

    // as over plain HTTP on another host, or when the browser refuses
    for (const writeText of ['is missing', 'rejects']) {
        test(`copies when the clipboard API ${writeText}`, async ({
            editor,
            context,
        }) => {
            await context.grantPermissions(['clipboard-read']);
            const read = await editor.evaluateHandle((writeText) => {
                const { clipboard } = navigator;
                const value =
                    writeText === 'rejects'
                        ? { writeText: () => Promise.reject(new Error()) }
                        : undefined;
                Object.defineProperty(navigator, 'clipboard', { value });
                return () => clipboard.readText();
            }, writeText);
            await openSidebar(editor);
            await sidebar(editor).diagnosticsButton.click();
            const diagnostics = libDialog(editor, DIAGNOSTICS_TITLE);
            const data = diagnostics.getByRole('textbox');
            await expect(data).toHaveValue(/Node-RED version: \d/);
            const text = await data.inputValue();
            await diagnostics
                .getByRole('button', { name: 'Copy to clipboard' })
                .click();
            await expect.poll(() => read.evaluate((read) => read())).toBe(text);
        });
    }

    test('says when the data cannot be copied', async ({ editor }) => {
        await editor.evaluate(() => {
            Object.defineProperty(navigator, 'clipboard', { value: undefined });
            document.execCommand = () => false;
        });
        await openSidebar(editor);
        await sidebar(editor).diagnosticsButton.click();
        const diagnostics = libDialog(editor, DIAGNOSTICS_TITLE);
        await expect(diagnostics.getByRole('textbox')).toHaveValue(
            /Node-RED version: \d/,
        );
        await diagnostics
            .getByRole('button', { name: 'Copy to clipboard' })
            .click();
        await expect(diagnostics.getByRole('alert')).toHaveText(
            'Unable to copy. Select the text and copy it yourself.',
        );
        await expect(diagnostics).toBeVisible();
        await expect(editor.getByText('Copied!')).toHaveCount(0);
    });

    test('says when the data cannot be loaded', async ({ editor }) => {
        await editor.route('**/homeassistant/diagnostics', (route) =>
            route.fulfill({ status: 500 }),
        );
        await openSidebar(editor);
        await sidebar(editor).diagnosticsButton.click();
        await expect(
            libDialog(editor, DIAGNOSTICS_TITLE).getByRole('textbox'),
        ).toHaveValue('Failed to fetch data');
    });
});

async function openStorage(page: Page) {
    await openSidebar(page);
    await sidebar(page).storageButton.click();
    const storage = libDialog(page, STORAGE_TITLE);
    const select = storage.getByRole('combobox', { name: 'Store' });
    await expect(select).toBeEnabled();
    return {
        storage,
        select,
        save: storage.getByRole('button', { name: 'Save' }),
        cancel: storage.getByRole('button', { name: 'Cancel' }),
    };
}

test.describe('context storage dialog', () => {
    test('lists the stores and saves the chosen one', async ({ editor }) => {
        const { storage, select, save } = await openStorage(editor);
        await expect(select.getByRole('option')).toHaveText([
            'memory (default)',
            'file',
        ]);
        await expect(select).toHaveValue('memory');
        await expect(storage).toContainText('otherwise, they reset');
        await select.selectOption('file');
        await expect(storage).toContainText('across restarts');

        const questions: string[] = [];
        editor.once('dialog', (question) => {
            questions.push(question.message());
            return question.accept();
        });
        const request = editor.waitForRequest(
            (request) => request.method() === 'POST',
        );
        await save.click();
        expect((await request).url()).toMatch(/\/homeassistant\/storage$/);
        expect((await request).postDataJSON()).toEqual({
            store: 'file',
            persistentAcknowledged: false,
        });
        expect(questions).toEqual([
            expect.stringContaining('Copy current Home Assistant data'),
        ]);
        await expect(editor.getByText('Context store updated.')).toBeVisible();
        await expect(storage).toBeHidden();

        const reopened = await openStorage(editor);
        await expect(reopened.select).toHaveValue('file');
    });

    test('stays open when a save fails', async ({ editor }) => {
        const { storage, select, save } = await openStorage(editor);
        await editor.route('**/homeassistant/storage', (route) =>
            route.fulfill({ status: 500 }),
        );
        await select.selectOption('file');
        editor.once('dialog', (question) => question.accept());
        await save.click();
        await expect(storage.getByRole('status')).toHaveText(
            'Unable to change the context store.',
        );
        await expect(select).toBeEnabled();
        await expect(select).toHaveValue('file');
    });

    test('tells of a save that fails after it closed', async ({ editor }) => {
        const { storage, select, save, cancel } = await openStorage(editor);
        let fail = () => {};
        const closed = new Promise<void>((resolve) => (fail = resolve));
        await editor.route('**/homeassistant/storage', async (route) => {
            if (route.request().method() !== 'POST') return route.fallback();
            await closed;
            await route.fulfill({ status: 500 });
        });
        await select.selectOption('file');
        editor.once('dialog', (question) => question.accept());
        await save.click();
        await cancel.click();
        await expect(storage).toBeHidden();

        // A dialog covers notifications, so this one waits
        const reopened = await openStorage(editor);
        const failed = editor.waitForResponse(
            (response) => response.status() === 500,
        );
        fail();
        await failed;
        const message = editor
            .locator('#red-ui-notifications')
            .getByText('Unable to change the context store.');
        await expect(message).toHaveCount(0);
        await reopened.cancel.click();
        await expect(message).toBeVisible();
    });

    test('saves nothing when declined or cancelled', async ({ editor }) => {
        const posts: string[] = [];
        editor.on('request', (request) => {
            if (
                request.method() === 'POST' &&
                request.url().includes('/homeassistant/')
            ) {
                posts.push(request.url());
            }
        });
        const { storage, select, save, cancel } = await openStorage(editor);
        await select.selectOption('file');
        editor.once('dialog', (question) => question.dismiss());
        await save.click();
        await expect(storage).toBeVisible();
        await cancel.click();
        await expect(storage).toBeHidden();

        const reopened = await openStorage(editor);
        await expect(reopened.select).toHaveValue('memory');
        expect(posts).toEqual([]);
    });
});

/** Adds three outdated nodes, on two flows and one a config node. */
async function importOldNodes(page: Page) {
    await importNodes(page, 'flow-switch', [
        {
            id: 'old-action',
            type: 'api-call-service',
            z: 'flow-switch',
            name: 'Old action',
            version: 8,
            server: SERVER_ID,
            x: 200,
            y: 2000,
            wires: [[]],
        },
        {
            id: 'old-config',
            type: 'ha-entity-config',
            name: 'Old config',
            version: 6,
            server: SERVER_ID,
            deviceConfig: '',
            entityType: 'switch',
            haConfig: [],
        },
    ]);
    // A type of node that is replaced by another
    await importNodes(page, 'flow-tag', [
        {
            id: 'old-sensor',
            type: 'ha-entity',
            z: 'flow-tag',
            name: 'Old sensor',
            version: 3,
            server: SERVER_ID,
            entityType: 'sensor',
            config: [],
            state: 'payload',
            stateType: 'msg',
            attributes: [],
            x: 200,
            y: 200,
            wires: [[]],
        },
    ]);
}

const upgradeButton = (page: Page) =>
    page.getByRole('button', { name: 'Update HA Nodes' });

async function openUpgrade(page: Page) {
    await importOldNodes(page);
    await upgradeButton(page).click();
    const upgrade = libDialog(page, UPGRADE_TITLE);
    await expect(upgrade).toBeVisible();
    return upgrade;
}

test.describe('upgrade dialog', () => {
    test('lists the outdated nodes by flow', async ({ editor }) => {
        await expect(upgradeButton(editor)).toBeHidden();
        const upgrade = await openUpgrade(editor);
        await expect(upgradeButton(editor)).toContainText('(3)');
        await expect(upgrade).toContainText(
            /switch\s*Old action\s*action\s*tag\s*Old sensor\s*entity\s*→ sensor\s*Configuration nodes\s*Old config/,
        );
        await expect(upgrade.getByRole('listitem')).toHaveCount(3);
        await expect(
            upgrade.getByRole('button', { name: 'Update Nodes' }),
        ).toBeFocused();

        await upgrade.getByRole('button', { name: 'Cancel' }).click();
        await expect(upgrade).toBeHidden();
        await expect(upgradeButton(editor)).toContainText('(3)');
        expect(await exportNode(editor, 'old-action')).toMatchObject({
            version: 8,
        });
    });

    test('reveals a node from its row', async ({ editor }) => {
        const upgrade = await openUpgrade(editor);
        await upgrade.getByText('Old action').click();
        await expect(upgrade).toHaveCount(0);
        await expectRevealed(editor, 'flow-switch', 'old-action');
    });

    test('marks the nodes that will get a notice', async ({ editor }) => {
        await importNodes(editor, 'flow-switch', [
            {
                id: 'old-events',
                type: 'server-events',
                z: 'flow-switch',
                name: 'Old events',
                version: 3,
                server: SERVER_ID,
                eventType: '',
                outputProperties: [],
                x: 200,
                y: 2100,
                wires: [[]],
            },
        ]);
        const upgrade = await openUpgrade(editor);
        const rows = upgrade.getByRole('listitem');
        await expect(rows.filter({ hasText: 'Old events' })).toContainText(
            'may behave differently',
        );
        await expect(rows.filter({ hasText: 'Old action' })).not.toContainText(
            'may behave differently',
        );

        await upgrade.getByRole('button', { name: 'Update Nodes' }).click();
        await expect(upgrade).toBeHidden();
        expect(await exportNode(editor, 'old-events')).toMatchObject({
            upgradeNotices: ['client-events'],
        });
    });

    test('upgrades the nodes', async ({ editor }) => {
        const upgrade = await openUpgrade(editor);
        await upgrade.getByRole('button', { name: 'Update Nodes' }).click();
        await expect(upgrade).toBeHidden();
        await expect(
            editor.getByText('Home Assistant nodes have been updated.'),
        ).toBeVisible();
        await expect(upgradeButton(editor)).toBeHidden();
        expect(await exportNode(editor, 'old-action')).toMatchObject({
            version: 9,
        });
        expect(await exportNode(editor, 'old-config')).toMatchObject({
            version: 7,
        });
        expect(
            await editor.evaluate(() => {
                const types: string[] = [];
                RED.nodes.eachNode((node: any) => {
                    if (node.name === 'Old sensor') types.push(node.type);
                });
                return types;
            }),
        ).toEqual(['ha-sensor']);
    });
});

test.describe('a locked flow', () => {
    const setLocked = (page: Page, flow: string, locked: boolean) =>
        page.evaluate(
            ({ flow, locked }) => {
                RED.workspaces.show(flow);
                RED.actions.invoke(
                    locked ? 'core:lock-flow' : 'core:unlock-flow',
                );
            },
            { flow, locked },
        );

    test('keeps its nodes, while the others are upgraded', async ({ page }) => {
        const errors = watchErrors(page);
        await recordComms(page);
        await loadEditor(page);
        await importOldNodes(page);
        // It stays the open tab, so it is where an import would land
        await setLocked(page, 'flow-switch', true);
        await expect(upgradeButton(page)).toContainText('(2)');

        await upgradeButton(page).click();
        const upgrade = libDialog(page, UPGRADE_TITLE);
        await expect(upgrade).toContainText(
            /Old config\s*ha-entity-config\s*On locked flows\. Unlock a flow to update its nodes\.\s*switch\s*Old action/,
        );
        await upgrade.getByRole('button', { name: 'Update Nodes' }).click();
        await expect(upgradeButton(page)).toBeHidden();

        expect(await exportNode(page, 'old-action')).toMatchObject({
            version: 8,
        });
        expect(
            await page.evaluate(() => {
                const sensors: string[] = [];
                RED.nodes.eachNode((node: any) => {
                    if (node.name === 'Old sensor') {
                        sensors.push(`${node.type} on ${node.z}`);
                    }
                });
                return sensors;
            }),
        ).toEqual(['ha-sensor on flow-tag']);

        await setLocked(page, 'flow-switch', false);
        await expect(upgradeButton(page)).toContainText('(1)');
        expect(errors).toEqual([]);
    });

    test('has no editor button on its issues', async ({ page }) => {
        await recordComms(page);
        await loadEditor(page);
        await importOldNodes(page);
        await publishIssues(page, [
            {
                nodeId: 'old-action',
                issues: [
                    {
                        type: 'outdatedLocked',
                        message: 'Outdated node on a locked flow.',
                        hidden: false,
                    },
                ],
            },
        ]);
        await openSidebar(page);
        await sidebar(page).toggle('Issues');
        const { edit, find } = issueButtons(
            sidebar(page).rows('Issues').filter({ hasText: 'Old action' }),
        );
        await expect(edit).toBeVisible();
        await setLocked(page, 'flow-switch', true);
        await expect(edit).toHaveCount(0);
        await expect(find).toBeVisible();
        await setLocked(page, 'flow-switch', false);
        await expect(edit).toBeVisible();
    });
});

test.describe('dialog keys', () => {
    const importDialog = (page: Page) =>
        page.getByRole('dialog', { name: 'Import nodes' });

    async function openDiagnostics(page: Page) {
        await openSidebar(page);
        await sidebar(page).diagnosticsButton.click();
        const diagnostics = libDialog(page, DIAGNOSTICS_TITLE);
        await expect(diagnostics).toBeVisible();
        return diagnostics;
    }

    async function openStorageAndFocus(page: Page) {
        const { storage, select } = await openStorage(page);
        await select.focus();
        return storage;
    }

    for (const [name, open] of [
        ['diagnostics', openDiagnostics],
        ['context storage', openStorageAndFocus],
        ['upgrade', openUpgrade],
    ] as const) {
        test(`Escape closes the ${name} dialog`, async ({ page }) => {
            const errors = watchErrors(page);
            await recordComms(page);
            await loadEditor(page);
            const opened = await open(page);
            await page.keyboard.press('Escape');
            await expect(opened).toBeHidden();
            await expect(importDialog(page)).toBeHidden();

            // Node-RED's shortcuts work again
            await page.keyboard.press('Control+i');
            await expect(importDialog(page)).toBeVisible();
            expect(errors).toEqual([]);
        });
    }

    for (const [name, open, close] of [
        ['diagnostics', openDiagnostics, 'Close'],
        ['context storage', openStorageAndFocus, 'Cancel'],
        ['upgrade', openUpgrade, 'Cancel'],
    ] as const) {
        test(`Node-RED ignores keys in the ${name} dialog`, async ({
            editor,
        }) => {
            const opened = await open(editor);
            await editor.keyboard.press('Control+i');
            await expect(opened).toBeVisible();
            await expect(importDialog(editor)).toBeHidden();

            await opened.getByRole('button', { name: close }).click();
            await editor.keyboard.press('Control+i');
            await expect(importDialog(editor)).toBeVisible();
        });
    }

    // It opens with the focus on a checkbox that it then hides
    test('Escape closes the context storage dialog before anything in it is focused', async ({
        editor,
    }) => {
        const { storage } = await openStorage(editor);
        await editor.keyboard.press('Escape');
        await expect(storage).toBeHidden();
    });
});
