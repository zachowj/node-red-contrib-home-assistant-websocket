import { expect, type Page } from '@playwright/test';

import {
    done,
    openNode,
    pickOption,
    receiveData,
    setCompanionVersion,
    test,
} from './helpers/editor';

const alert = (page: Page) => page.locator('#integrationAlert');
const exposeAs = (page: Page) => page.locator('#exposed-as-row');

async function cancel(page: Page) {
    // past the notifications, which can lie over the button
    await page.locator('#node-dialog-cancel').dispatchEvent('click');
    await expect(page.locator('#node-dialog-cancel')).toHaveCount(0);
}

test('webhook: the alert follows the integration version', async ({
    editor,
}) => {
    await openNode(editor, 'webhook-default');
    // the no-data warning stands in until the server sends its entities
    await expect(alert(editor)).toBeHidden();
    await receiveData(editor);
    await expect(alert(editor)).toContainText("isn't loaded");

    await setCompanionVersion(editor, '5.0.0');
    await expect(alert(editor)).toContainText('version 5.1.0+');
    await expect(alert(editor)).toContainText('has 5.0.0');

    // a version that can't be compared isn't called too old
    await setCompanionVersion(editor, 'dev');
    await expect(alert(editor)).toBeHidden();

    await setCompanionVersion(editor, '5.1.0');
    await expect(alert(editor)).toBeHidden();
    // the alert never takes the row away
    await expect(exposeAs(editor)).toBeVisible();
});

test('button: the alert checks the entity config server', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'button-default');
    await expect(alert(editor)).toContainText("isn't loaded");
    await setCompanionVersion(editor, '5.1.0');
    await expect(alert(editor)).toBeHidden();
    await cancel(editor);

    await openNode(editor, 'button-empty-values');
    await expect(alert(editor)).toContainText('Select an entity config');
});

for (const id of [
    'events-all-default',
    'zone-default',
    'time-default',
    'tag-lists',
]) {
    test(`${id}: expose-as needs the integration`, async ({ editor }) => {
        await receiveData(editor);
        await openNode(editor, id);
        await expect(exposeAs(editor)).toBeHidden();
        await expect(alert(editor)).toHaveCount(0);
        await cancel(editor);

        await setCompanionVersion(editor, '1.0.0');
        await openNode(editor, id);
        await expect(exposeAs(editor)).toBeVisible();
        await expect(exposeAs(editor)).toContainText('Expose as');
    });
}

test('device: expose-as is for triggers only', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'device-default');
    await expect(exposeAs(editor)).toBeVisible();
    await pickOption(editor, '#node-input-deviceType', 'Action');
    await expect(exposeAs(editor)).toBeHidden();
});

test('number: expose-as is for listen mode, without the integration too', async ({
    editor,
}) => {
    await openNode(editor, 'number-set');
    await expect(exposeAs(editor)).toBeHidden();
    await pickOption(editor, '#node-input-mode', 'listen for changes');
    await expect(exposeAs(editor)).toBeVisible();
    await done(editor);
});

for (const [id, field, entityType] of [
    ['button-default', 'entityConfig', 'button'],
    ['switch-default', 'entityConfig', 'switch'],
    ['number-default', 'entityConfig', 'number'],
    ['select-default', 'entityConfig', 'select'],
    ['text-default', 'entityConfig', 'text'],
    ['time-entity-default', 'entityConfig', 'time'],
    ['sensor-default', 'entityConfig', 'sensor'],
    ['binary-sensor-default', 'entityConfig', 'binary_sensor'],
    ['number-default', 'exposeAsEntityConfig', 'switch'],
    ['webhook-default', 'exposeAsEntityConfig', 'switch'],
    ['events-all-default', 'exposeAsEntityConfig', 'switch'],
] as const) {
    test(`${id}: a config added from ${field} is a ${entityType}`, async ({
        editor,
    }) => {
        await setCompanionVersion(editor, '9.0.0');
        await openNode(editor, id);
        await editor.locator(`#node-input-btn-${field}-add`).click();
        await expect(
            editor.locator('#node-config-input-entityType'),
        ).toHaveJSProperty('value', entityType);
    });
}
