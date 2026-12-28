import { expect } from '@playwright/test';

import { done, exportNode, openNode, test } from './helpers/editor';

test('a response keeps the picked type through a change of mode', async ({
    editor,
}) => {
    const id = 'sentence-response-msg';
    await openNode(editor, id);
    const response = editor.locator('ha-ws-typed-input#node-input-response');
    await expect(response).toHaveJSProperty('type', 'msg');
    await expect(response).toHaveJSProperty('value', 'payload');

    await response.locator('.type-select button').click();
    await response.locator('[role="option"][data-value="global"]').click();
    const mode = editor.locator('#node-input-mode');
    await mode.selectOption('trigger');
    await expect(response).toBeHidden();
    await expect(editor.locator('ha-ws-editable-list#sentences')).toBeVisible();
    await mode.selectOption('response');
    await expect(response).toBeVisible();
    await expect(editor.locator('ha-ws-editable-list#sentences')).toBeHidden();
    await expect(response).toHaveJSProperty('type', 'global');
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        response: 'payload',
        responseType: 'global',
        inputs: 1,
    });
});

test('a trigger node saved from response mode has no input', async ({
    editor,
}) => {
    const id = 'sentence-response-str';
    await openNode(editor, id);
    await editor.locator('#node-input-mode').selectOption('trigger');
    await editor.locator('ha-ws-editable-list#sentences input').fill('Hello');
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        mode: 'trigger',
        inputs: 0,
    });
});

test('a dynamic response has a fallback and a timeout', async ({ editor }) => {
    await openNode(editor, 'sentence-dynamic');
    const label = editor.locator('label[for="node-input-triggerResponse"]');
    const timeout = editor.locator('#node-input-responseTimeout');
    await expect(label).toHaveText('Fallback Response');
    await expect(timeout).toBeVisible();

    const type = editor.locator('#node-input-triggerResponseType');
    await type.selectOption('fixed');
    await expect(label).toHaveText('Response');
    await expect(timeout).toBeHidden();
    await type.selectOption('dynamic');
    await expect(label).toHaveText('Fallback Response');
    await expect(timeout).toBeVisible();
});
