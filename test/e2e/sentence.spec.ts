import { expect } from '@playwright/test';

import {
    done,
    exportNode,
    openNode,
    pickOption,
    receiveData,
    test,
} from './helpers/editor';

test('a response keeps the picked type through a change of mode', async ({
    editor,
}) => {
    await receiveData(editor);
    const id = 'sentence-response-msg';
    await openNode(editor, id);
    const response = editor.locator('ha-ws-typed-input#node-input-response');
    await expect(response).toHaveJSProperty('type', 'msg');
    await expect(response).toHaveJSProperty('value', 'payload');

    await response.locator('.type-select button').click();
    await response.locator('[role="option"][data-value="global"]').click();
    await pickOption(editor, '#node-input-mode', 'trigger');
    await expect(response).toBeHidden();
    await expect(editor.locator('ha-ws-editable-list#sentences')).toBeVisible();
    await pickOption(editor, '#node-input-mode', 'response');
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
    await receiveData(editor);
    const id = 'sentence-response-str';
    await openNode(editor, id);
    await pickOption(editor, '#node-input-mode', 'trigger');
    await editor.locator('ha-ws-editable-list#sentences input').fill('Hello');
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        mode: 'trigger',
        inputs: 0,
    });
});

test('a dynamic response has a fallback and a timeout', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'sentence-dynamic');
    const label = editor.locator('#node-input-triggerResponse label');
    const timeout = editor.locator('#node-input-responseTimeout');
    await expect(label).toHaveText('Fallback Response');
    await expect(timeout).toBeVisible();

    await pickOption(editor, '#node-input-triggerResponseType', 'fixed');
    await expect(label).toHaveText('Response');
    await expect(timeout).toBeHidden();
    await pickOption(editor, '#node-input-triggerResponseType', 'dynamic');
    await expect(label).toHaveText('Fallback Response');
    await expect(timeout).toBeVisible();
});

test('a response node never shows the timeout', async ({ editor }) => {
    await receiveData(editor);
    const id = 'sentence-dynamic';
    const timeout = editor.locator('#node-input-responseTimeout');
    await openNode(editor, id);
    await pickOption(editor, '#node-input-mode', 'response');
    await expect(timeout).toBeHidden();
    await done(editor);

    await openNode(editor, id);
    await expect(editor.locator('#sentence-response-row')).toBeVisible();
    await expect(timeout).toBeHidden();
});

test('a change to trigger mode shows the timeout only for a dynamic response', async ({
    editor,
}) => {
    await receiveData(editor);
    const timeout = editor.locator('#node-input-responseTimeout');
    await openNode(editor, 'sentence-response-str');
    await pickOption(editor, '#node-input-mode', 'trigger');
    await expect(
        editor.locator('#node-input-triggerResponseType'),
    ).toBeVisible();
    await expect(timeout).toBeHidden();

    await pickOption(editor, '#node-input-triggerResponseType', 'dynamic');
    await expect(timeout).toBeVisible();
    await pickOption(editor, '#node-input-mode', 'response');
    await expect(timeout).toBeHidden();
    await pickOption(editor, '#node-input-mode', 'trigger');
    await expect(timeout).toBeVisible();
});
