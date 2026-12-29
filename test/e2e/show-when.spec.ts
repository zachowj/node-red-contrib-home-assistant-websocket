import { expect } from '@playwright/test';

import { done, openNode, pickOption, test } from './helpers/editor';

test('get entities: shows the rows of the output type', async ({ editor }) => {
    await openNode(editor, 'get-entities-default');
    const rows = [
        '#node-input-outputEmptyResults',
        '#output_location',
        '#node-input-outputResultsCount',
    ].map((selector) => editor.locator(selector));

    for (const [type, visible] of [
        ['array', [true, true, false]],
        ['count', [false, true, false]],
        ['random', [false, true, true]],
        ['split', [false, false, false]],
        ['array', [true, true, false]],
    ] as const) {
        await pickOption(editor, '#node-input-outputType', type);
        for (const [index, row] of rows.entries()) {
            await expect(row, type).toBeVisible({ visible: visible[index] });
        }
    }
});

test('get history: shows the output location for an array only', async ({
    editor,
}) => {
    await openNode(editor, 'get-history-default');
    const row = editor.locator('#get-history-output-location');
    await expect(row).toBeVisible();
    await pickOption(editor, '#node-input-outputType', 'split');
    await expect(row).toBeHidden();
    await done(editor);

    await openNode(editor, 'get-history-default');
    await expect(row).toBeHidden();
    await pickOption(editor, '#node-input-outputType', 'array');
    await expect(row).toBeVisible();
});

test('sentence: shows the rows of the mode', async ({ editor }) => {
    await openNode(editor, 'sentence-list');
    const trigger = [
        '#sentences',
        '#node-input-triggerResponseType',
        '#node-input-triggerResponse',
    ].map((selector) => editor.locator(selector));
    const response = editor.locator('#sentence-response-row');
    for (const row of trigger) await expect(row).toBeVisible();
    await expect(response).toBeHidden();

    await pickOption(editor, '#node-input-mode', 'response');
    for (const row of trigger) await expect(row).toBeHidden();
    await expect(editor.locator('#exposed-as-row')).toBeHidden();
    await expect(response).toBeVisible();
});
