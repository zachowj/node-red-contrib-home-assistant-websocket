import { expect, type Page } from '@playwright/test';

import {
    done,
    exportNode,
    openNode,
    pickOption,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

async function openEntityConfig(page: Page) {
    await page.locator('#node-input-btn-entityConfig-edit').click();
    await expect(
        page.locator('ha-ws-entity-config-form [data-field="name"]'),
    ).toBeVisible();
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

    const options = editor.locator(
        'ha-ws-entity-config-form ha-ws-editable-list',
    );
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

test('entity type is hidden once something has set it', async ({ editor }) => {
    const type = editor.locator('#node-config-input-entityType');

    await openNode(editor, 'select-options-host');
    await openEntityConfig(editor);
    await expect(type).toBeHidden();
    await expect(type).toHaveJSProperty('value', 'select');
    await editor.getByRole('button', { name: 'Update' }).click();
    await expect(type).toHaveCount(0);

    // The select node sets the type of a config added from it
    await editor.locator('#node-input-btn-entityConfig-add').click();
    await expect(
        editor.locator('ha-ws-entity-config-form [data-field="name"]'),
    ).toBeVisible();
    await expect(type).toBeHidden();
    await expect(type).toHaveJSProperty('value', 'select');
});

test('entity type can be selected when the node does not set it', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'update-config-default');
    await editor.locator('#node-input-btn-entityConfig-add').click();

    await expect(editor.locator('#node-config-input-entityType')).toBeVisible();

    // the rows follow the type that is picked
    const resend = editor.locator('#node-config-input-resend');
    await expect(resend).toBeVisible();
    await pickOption(editor, '#node-config-input-entityType', 'switch');
    await expect(resend).toBeHidden();
});

test('entity config shows the values changed at runtime', async ({
    editor,
}) => {
    await editor.route('**/homeassistant/runtimeConfig/*', (route) =>
        route.fulfill({
            json: { name: 'select-options', icon: 'mdi:a/b', options: ['x'] },
        }),
    );
    await openNode(editor, 'select-options-host');
    await openEntityConfig(editor);

    const values = editor.locator('ha-ws-entity-config-form .runtime');
    await expect(values).toHaveText([/mdi:a\/b\s*$/, /: x\s*$/]);
    await editor.locator('#node-config-input-persistConfig input').check();
    await editor.getByRole('button', { name: 'Update' }).click();
    await done(editor);

    expect(await exportNode(editor, 'select-options')).toMatchObject({
        persistConfig: true,
        haConfig: expect.arrayContaining([{ property: 'icon', value: '' }]),
    });
});

test('a config added with a picked type is saved with its values', async ({
    editor,
}) => {
    // a new config has no values changed at runtime to ask for
    const asked: string[] = [];
    editor.on('request', (request) => {
        if (request.url().includes('/runtimeConfig/')) {
            asked.push(request.url());
        }
    });
    await receiveData(editor);
    await openNode(editor, 'update-config-default');
    await editor.locator('#node-input-btn-entityConfig-add').click();
    const prefix = editor.locator(
        'ha-ws-entity-config-form [data-field="object_id"] .prefix',
    );
    await editor
        .locator('#node-config-input-server')
        .selectOption('e2e-server');
    await pickOption(editor, '#node-config-input-entityType', 'sensor');
    await expect(prefix).toHaveText('sensor.');
    await editor
        .locator('ha-ws-entity-config-form [data-field="name"] input')
        .fill('Added');
    await editor.locator('#node-config-input-resend input').check();
    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);

    const added = await editor.evaluate(() => {
        const { RED } = window as any;
        let found: any;
        RED.nodes.eachConfig((node: any) => {
            if (
                node.haConfig?.some(
                    (c: { value: unknown }) => c.value === 'Added',
                )
            ) {
                found = node;
            }
        });
        return {
            entityType: found.entityType,
            resend: found.resend,
            valid: found.valid,
            haConfig: found.haConfig.map(
                (c: { property: string }) => c.property,
            ),
        };
    });
    expect(asked).toEqual([]);
    expect(added).toStrictEqual({
        entityType: 'sensor',
        resend: true,
        valid: true,
        haConfig: [
            'name',
            'object_id',
            'icon',
            'entity_picture',
            'entity_category',
            'device_class',
            'unit_of_measurement',
            'state_class',
        ],
    });
});
