import { expect, Page } from '@playwright/test';

import { done, openNode, receiveData, test } from './helpers/editor';

/** Answers the tags route with a tag per request, named by `name`. */
async function mockTags(
    page: Page,
    name: (serverId: string, update: boolean) => string,
): Promise<void> {
    await page.route('**/homeassistant/tags/**', (route) => {
        const url = new URL(route.request().url());
        const serverId = url.pathname.split('/').pop()!;
        const update = url.searchParams.get('update') === 'true';
        return route.fulfill({
            json: [{ id: 'tag-evening', name: name(serverId, update) }],
        });
    });
}

/** The names the first tag row offers. */
async function expectOptions(page: Page, ...names: string[]): Promise<void> {
    const select = page.locator('#tags ha-ws-select').first();
    await select.locator('button').click();
    await expect(select.getByRole('option')).toHaveText(['ALL TAGS', ...names]);
    await page.keyboard.press('Escape');
}

test('the tag tray loads the tags on each open', async ({ editor }) => {
    await receiveData(editor);
    let requests = 0;
    await mockTags(editor, () => `Load ${++requests}`);

    await openNode(editor, 'tag-lists');
    await expectOptions(editor, 'Load 1');
    await done(editor);
    await openNode(editor, 'tag-lists');
    await expectOptions(editor, 'Load 2');
});

test('the refresh button asks Home Assistant for the tags again', async ({
    editor,
}) => {
    await receiveData(editor);
    await mockTags(editor, (_serverId, update) =>
        update ? 'Fresh' : 'Cached',
    );
    await openNode(editor, 'tag-lists');
    await expectOptions(editor, 'Cached');

    await editor.getByRole('button', { name: 'refresh tag list' }).click();
    await expectOptions(editor, 'Fresh');
});

test('the tag tray loads the tags of the server it changes to', async ({
    editor,
}) => {
    await receiveData(editor);
    await mockTags(editor, (serverId) => `On ${serverId}`);
    await openNode(editor, 'tag-lists');
    await expectOptions(editor, 'On e2e-server');

    // the listener on the server row is attached late, to skip the first fill
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');
    await expectOptions(editor, 'On e2e-server-other');
});

test('the tag tray asks for a deploy while the server is not ready', async ({
    editor,
}) => {
    await receiveData(editor);
    await editor.route('**/homeassistant/tags/**', (route) =>
        route.fulfill({ status: 503, json: { error: 'not ready' } }),
    );
    await openNode(editor, 'tag-lists');

    await expect(
        editor.getByText(
            'Deploy a valid server config for autocomplete to show results.',
        ),
    ).toBeVisible();
    await expect(
        editor.getByText('No tags found in Home Assistant'),
    ).toBeHidden();
});
