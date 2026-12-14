import { expect } from '@playwright/test';

import {
    done,
    expectFullWidth,
    exportNode,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

test('saves the targets without blanks or repeats', async ({ editor }) => {
    const id = 'trigger-state-empty-lists';
    await seedCommsStores(editor);
    await openNode(editor, id);

    const targets = editor.locator('ha-ws-target-list');
    const addSubstring = targets.getByRole('button', { name: 'Add substring' });
    // one repeated and one blank
    await addSubstring.click();
    await targets.getByRole('textbox').last().fill('kitchen');
    await addSubstring.click();
    await targets.getByRole('textbox').last().fill('kitchen');
    await addSubstring.click();
    await targets.getByRole('button', { name: 'Add entity' }).click();
    const entity = targets.locator('ha-ws-entity-selector');
    await entity.locator('.field').click();
    await entity
        .locator('[role="option"]')
        .filter({ hasText: 'Front door' })
        .first()
        .click();

    await done(editor);

    expect((await exportNode(editor, id)).entities).toStrictEqual({
        entity: ['binary_sensor.front_door'],
        substring: ['kitchen'],
        regex: [],
    });
});

test('the target list follows the server row', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'trigger-state-default');
    const field = editor.locator('ha-ws-target-list .field');
    await expect(field).toContainText('Kitchen temperature');

    // the listener on the server row is attached late, to skip the first fill
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');

    await expect(field).toContainText('sensor.kitchen_temperature');
    await expect(field).not.toContainText('Kitchen temperature');
});

test('the Node-RED rows end where the lib rows do', async ({ editor }) => {
    await expectFullWidth(
        editor,
        'trigger-state-default',
        'ha-ws-target-list',
        ['#node-input-name'],
    );
});
