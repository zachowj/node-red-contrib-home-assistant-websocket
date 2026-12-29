import { expect, Page } from '@playwright/test';

import { SERVER_ID } from './env';
import { readFlowNodesByFile } from './fixtures';
import {
    done,
    exportNode,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

/**
 * Tabs through the dialog, starting at the name, and returns what got the
 * focus inside the form.
 */
async function tabStops(page: Page): Promise<string[]> {
    await page.locator('#node-input-name input').focus();
    const stops: string[] = [];
    for (let i = 0; i < 60; i++) {
        const stop = await page.evaluate(() => {
            let active = document.activeElement;
            if (!active?.closest('#dialog-form')) return;
            const host = active.id;
            while (active.shadowRoot?.activeElement) {
                active = active.shadowRoot.activeElement;
            }
            return host || active.id || active.tagName.toLowerCase();
        });
        if (!stop) break;
        stops.push(stop);
        await page.keyboard.press('Tab');
    }
    return stops;
}

test('locks what is below the server until its data arrives', async ({
    editor,
}) => {
    await openNode(editor, 'action-default');
    const queue = editor.locator('#node-input-queue button');

    await expect(editor.locator('#noDataAlert')).toBeVisible();
    await expect(editor.locator('#node-input-queue')).toHaveCSS(
        'opacity',
        '0.5',
    );
    await queue.focus();
    await expect(queue).not.toBeFocused();
    expect(await tabStops(editor)).not.toContain('node-input-queue');
    await expect(editor.locator('#node-input-server')).toBeEnabled();
    await editor.locator('#node-input-server').focus();
    await expect(editor.locator('#node-input-server')).toBeFocused();

    await seedCommsStores(editor);
    await expect(editor.locator('#node-input-queue')).toHaveCSS('opacity', '1');
    await queue.focus();
    await expect(queue).toBeFocused();
});

test('follows the data of the picked server', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'action-default');
    const queue = editor.locator('#node-input-queue button');
    const server = editor.locator('#node-input-server');

    await queue.focus();
    await expect(queue).toBeFocused();
    await server.selectOption('e2e-server-other');
    await queue.focus();
    await expect(queue).not.toBeFocused();
    await server.selectOption(SERVER_ID);
    await queue.focus();
    await expect(queue).toBeFocused();
});

test('Done keeps the locked values and saves the name', async ({ editor }) => {
    const id = 'action-default';
    const before = await exportNode(editor, id);
    await openNode(editor, id);
    await editor.locator('#node-input-name input').fill('Renamed');
    await done(editor);
    const after = await exportNode(editor, id);
    // Node-RED moves a node it has widened for its new label
    expect(after).toStrictEqual({ ...before, name: 'Renamed', x: after.x });
});

test('leaves an entity node editable', async ({ editor }) => {
    await openNode(editor, 'number-default');
    await expect(editor.locator('#noDataAlert')).toBeVisible();
    const mode = editor.locator('#node-input-mode button');
    await mode.focus();
    await expect(mode).toBeFocused();
});

test('takes the server row over the entity config', async ({ editor }) => {
    await seedCommsStores(editor);
    await editor.evaluate(() => {
        const { nodes } = (window as any).RED;
        nodes.node('update-config-entity').server = 'e2e-server-other';
    });
    await openNode(editor, 'update-config-all-types');
    await expect(editor.locator('#noDataAlert')).toBeHidden();
});

test('warns below the selection, and locks only action and device', async ({
    editor,
}) => {
    // the first of each type, whose selection points at a server
    const nodes = new Map<string, string>();
    for (const node of readFlowNodesByFile().flatMap(({ nodes }) => nodes)) {
        const selects = 'server' in node || 'entityConfig' in node;
        if (selects && !nodes.has(node.type)) nodes.set(node.type, node.id);
    }
    test.setTimeout(60_000 + nodes.size * 10_000);
    // They would cover the Cancel button
    await editor.addStyleTag({
        content: '#red-ui-notifications { display: none !important; }',
    });

    for (const [type, id] of nodes) {
        await test.step(type, async () => {
            // the sensor fixtures have no entity config, so give them one
            const entityType = /^ha-(binary-)?sensor$/.test(type)
                ? type.slice(3).replace('-', '_')
                : undefined;
            if (entityType) {
                await editor.evaluate(
                    ({ id, entityType }) => {
                        const { nodes } = (window as any).RED;
                        nodes.node('update-config-entity').entityType =
                            entityType;
                        nodes.node(id).entityConfig = 'update-config-entity';
                    },
                    { id, entityType },
                );
            }
            await openNode(editor, id);
            const locks = ['api-call-service', 'ha-device'].includes(type);
            const found = await editor.evaluate(() => {
                const rows = [
                    ...document.querySelector('#dialog-form')!.children,
                ];
                const selection = rows.findIndex((row) =>
                    row.querySelector(
                        '#node-input-server, #node-input-entityConfig',
                    ),
                );
                const locked = (row: Element) => (row as HTMLElement).inert;
                const below = rows
                    .slice(selection + 2)
                    .filter((row) => (row as HTMLElement).checkVisibility());
                return {
                    selection,
                    next: rows[selection + 1]?.id,
                    above: rows.slice(0, selection + 2).filter(locked).length,
                    below: below.length,
                    locked: below.filter(locked).length,
                };
            });
            expect(found.selection, type).toBeGreaterThan(-1);
            expect(found, type).toMatchObject({
                next: 'noDataAlert',
                above: 0,
                locked: locks ? found.below : 0,
            });
            await editor.locator('#node-dialog-cancel').click();
            await expect(editor.locator('#node-dialog-ok')).toHaveCount(0);
        });
    }
});
