import { expect } from '@playwright/test';

import {
    done,
    exportNode,
    openNode,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

declare const RED: any;

test('a fresh sentence tray opens at a usable width and can be resized', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'sentence-empty-list');
    const tray = editor.locator('.red-ui-tray:visible').last();
    const handle = tray.locator('.red-ui-tray-resize-handle');
    const initial = (await tray.boundingBox())!;
    expect(initial.width).toBeLessThanOrEqual(550);
    const alert = editor.locator('#integrationAlert');
    await expect(alert).toBeVisible();
    expect(
        await alert.evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(Math.ceil((await alert.boundingBox())!.width));

    const drag = async (delta: number) => {
        const bounds = (await handle.boundingBox())!;
        await editor.mouse.move(
            bounds.x + bounds.width / 2,
            bounds.y + bounds.height / 2,
        );
        await editor.mouse.down();
        await editor.mouse.move(
            bounds.x + bounds.width / 2 + delta,
            bounds.y + bounds.height / 2,
            { steps: 5 },
        );
        await editor.mouse.up();
    };
    await drag(-200);
    const expanded = (await tray.boundingBox())!;
    expect(expanded.width).toBeGreaterThan(initial.width + 100);
    expect((await alert.boundingBox())!.width).toBeGreaterThan(
        initial.width + 50,
    );
    await drag(200);
    const narrowed = (await tray.boundingBox())!;
    expect(narrowed.width).toBeLessThan(expanded.width - 100);
});

test('tag refresh button is separated from the list border', async ({
    editor,
}) => {
    await openNode(editor, 'tag-lists');
    const refresh = (await editor
        .getByRole('button', { name: 'refresh tag list' })
        .boundingBox())!;
    const list = (await editor.locator('#tags .box').boundingBox())!;
    expect(list.y - (refresh.y + refresh.height)).toBeGreaterThanOrEqual(4);
});

for (const [id, valueType] of [
    ['sentence-list', 'results'],
    ['tag-lists', 'triggerId'],
] as const) {
    test(`${id} saves an added custom output property`, async ({ editor }) => {
        await receiveData(editor);
        const before = await exportNode(editor, id);
        await openNode(editor, id);
        const outputs = editor.locator('ha-ws-output-properties');
        await outputs.getByRole('button', { name: 'Add' }).click();
        await outputs
            .getByRole('combobox', { name: 'Property' })
            .last()
            .fill('custom');
        const newValue = outputs
            .locator('.row')
            .last()
            .locator('ha-ws-typed-input')
            .last();
        await newValue.locator('.type-select button').click();
        await newValue
            .locator(`[role="option"][data-value="${valueType}"]`)
            .click();
        await done(editor);

        expect((await exportNode(editor, id)).outputProperties).toEqual([
            ...(before.outputProperties as unknown[]),
            {
                property: 'custom',
                propertyType: 'msg',
                value: '',
                valueType,
            },
        ]);
    });
}

test('sentence list adds, removes, and drops empty rows on save', async ({
    editor,
}) => {
    await receiveData(editor);
    const id = 'sentence-list';
    await openNode(editor, id);

    const list = editor.locator('#sentences');
    await expect(list).toBeVisible();
    await list.getByRole('button', { name: 'Remove' }).first().click();
    await list.getByRole('button', { name: 'Add' }).click();
    await list.locator('input').last().fill('  Good night  ');
    await list.getByRole('button', { name: 'Add' }).click();

    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        sentences: ['Turn off the lights', '  Good night  '],
    });
});

test('the tag tray warns while Home Assistant has no tags', async ({
    editor,
}) => {
    await receiveData(editor);
    let tags: object[] = [];
    await editor.route('**/homeassistant/tags/**', (route) =>
        route.fulfill({ json: tags }),
    );
    await openNode(editor, 'tag-lists');
    const alert = editor.getByText('No tags found in Home Assistant');
    await expect(alert).toBeVisible();
    // the lib's banner is a block, so it spans the form
    await expect(alert).toHaveCSS('display', 'block');

    tags = [{ id: 'tag-evening', name: 'Evening', tag_id: 'tag-evening' }];
    await editor.getByRole('button', { name: 'refresh tag list' }).click();
    await expect(alert).toBeHidden();
});

test('tag lists keep refresh in the header and clean values on save', async ({
    editor,
}) => {
    await receiveData(editor);
    const id = 'tag-lists';
    await editor.route('**/homeassistant/tags/**', (route) =>
        route.fulfill({
            json: [
                {
                    id: 'tag-evening',
                    name: 'Evening',
                    tag_id: 'tag-evening',
                },
            ],
        }),
    );
    await openNode(editor, id);

    const tags = editor.locator('#tags');
    const refresh = editor.getByRole('button', { name: 'refresh tag list' });
    await expect(tags).toBeVisible();
    // beside the list's label
    const label = (await tags
        .getByText('Tags', { exact: true })
        .boundingBox())!;
    const button = (await refresh.boundingBox())!;
    expect(button.x).toBeGreaterThan(label.x + label.width);
    expect(button.y).toBeLessThan(label.y + label.height);

    const refreshRequest = editor.waitForRequest((request) => {
        const url = new URL(request.url());
        return (
            url.pathname.endsWith('/homeassistant/tags/e2e-server') &&
            url.searchParams.get('update') === 'true'
        );
    });
    await refresh.click();
    await refreshRequest;

    await tags.getByRole('button', { name: 'Remove' }).nth(1).click();
    await tags.locator('ha-ws-select').first().click();
    await editor.getByRole('option', { name: 'Evening' }).click();

    const devices = editor.locator('#devices');
    await devices.getByRole('button', { name: 'Add' }).click();
    await devices.locator('input').last().fill('  ');
    await devices.getByRole('button', { name: 'Add' }).click();
    await devices.locator('input').last().fill('device-custom');
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        tags: ['tag-evening'],
        devices: ['device-thermometer', 'device-custom'],
    });
});

test('a tag node with only blank tags is invalid and saves none', async ({
    editor,
}) => {
    // as a flow saved before blanks were dropped, or a new node, holds them
    const id = 'tag-blank';
    await editor.evaluate((id) => {
        const source = RED.nodes.node('tag-empty-lists');
        const [config] = RED.nodes.createExportableNodeSet([source]);
        RED.nodes.import([{ ...config, id, tags: [''] }]);
    }, id);
    const isValid = () => editor.evaluate((id) => RED.nodes.node(id).valid, id);

    expect(await isValid()).toBe(false);
    expect((await exportNode(editor, id)).tags).toEqual(['']);

    await openNode(editor, id);
    await expect(editor.locator('#tags #error')).toHaveText('Required');
    await expect(editor.locator('#devices #error')).toHaveCount(0);
    await done(editor);

    expect((await exportNode(editor, id)).tags).toEqual([]);
    expect(await isValid()).toBe(false);
});
