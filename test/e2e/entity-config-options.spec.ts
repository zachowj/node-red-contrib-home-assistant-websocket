import { expect, type Page } from '@playwright/test';

import {
    done,
    exportNode,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

async function openEntityConfig(page: Page) {
    await page.locator('#node-input-btn-entityConfig-edit').click();
    await expect(page.locator('#node-config-input-entityType')).toBeVisible();
}

for (const pass of ['empty', 'seeded']) {
    test(`entity config options round-trip, ${pass} comms stores`, async ({
        editor,
    }) => {
        if (pass === 'seeded') await seedCommsStores(editor);

        const before = await exportNode(editor, 'select-options');
        await openNode(editor, 'select-options-host');
        await openEntityConfig(editor);
        await editor.getByRole('button', { name: 'Update' }).click();
        await done(editor);

        expect(await exportNode(editor, 'select-options')).toStrictEqual(
            before,
        );
        expect(
            await editor.evaluate(() => (window as any).RED.nodes.dirty()),
        ).toBe(false);
    });
}

test('entity config options can be added, removed, and reordered', async ({
    editor,
}) => {
    await openNode(editor, 'select-options-host');
    await openEntityConfig(editor);

    const options = editor.locator('ha-ws-editable-list#ha-config-options');
    await expect(options).toBeVisible();
    await options.getByRole('button', { name: 'Add' }).click();
    await options.locator('input').last().fill('quiet');
    await options.locator('.handle').first().press('Alt+ArrowDown');
    await options.getByRole('button', { name: 'Remove' }).nth(1).click();

    await editor.getByRole('button', { name: 'Update' }).click();
    await done(editor);

    expect(await exportNode(editor, 'select-options')).toMatchObject({
        haConfig: [
            { property: 'name', value: 'select-options' },
            { property: 'object_id', value: '' },
            { property: 'icon', value: '' },
            { property: 'entity_picture', value: '' },
            { property: 'entity_category', value: '' },
            { property: 'options', value: ['comfort', '', 'quiet'] },
        ],
    });
});
