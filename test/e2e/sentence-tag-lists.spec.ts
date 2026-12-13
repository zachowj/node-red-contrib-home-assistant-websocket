import { expect } from '@playwright/test';

import { done, exportNode, openNode, test } from './helpers/editor';

test('sentence list adds, removes, and drops empty rows on save', async ({
    editor,
}) => {
    const id = 'sentence-list';
    await openNode(editor, id);

    const list = editor.locator('ha-ws-editable-list#sentences');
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

test('tag lists keep refresh in the header and clean values on save', async ({
    editor,
}) => {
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

    const tags = editor.locator('ha-ws-editable-list#tags');
    const refresh = tags.locator('#ha-tag-update-tag-list');
    await expect(tags).toBeVisible();
    await expect(refresh).toHaveAttribute('slot', 'header');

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

    const devices = editor.locator('ha-ws-editable-list#devices');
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
