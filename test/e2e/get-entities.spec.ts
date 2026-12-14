import { expect } from '@playwright/test';

import {
    done,
    expectAligned,
    expectFullWidth,
    exportNode,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

test('get entities saves edited and added rules and the result count', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'get-entities-default');
    const list = editor.locator('#conditions-list');
    const property = list.locator('ha-ws-property-combobox').first();
    await property.getByRole('combobox').fill('attributes.friendly_name');
    await list
        .locator('ha-ws-typed-input')
        .first()
        .locator('input')
        .fill('Kitchen');
    await list.getByRole('button', { name: 'add area' }).click();
    await list.getByLabel('Area Property').selectOption('name');
    await list
        .locator('ha-ws-typed-input')
        .nth(1)
        .locator('input')
        .fill('Downstairs');
    await editor.locator('#node-input-outputType').selectOption('split');
    await expect(editor.locator('#output_location')).toBeHidden();
    await editor.locator('#node-input-outputType').selectOption('random');
    await expect(
        editor.locator('#node-input-outputResultsCount'),
    ).toBeVisible();
    await editor.locator('#node-input-outputResultsCount input').fill('4');
    await done(editor);
    expect(await exportNode(editor, 'get-entities-default')).toMatchObject({
        outputType: 'random',
        outputResultsCount: '4',
        rules: [
            {
                condition: 'state_object',
                property: 'attributes.friendly_name',
                logic: 'is',
                value: 'Kitchen',
                valueType: 'str',
            },
            {
                condition: 'area_registry',
                property: 'name',
                logic: 'is',
                value: 'Downstairs',
                valueType: 'str',
            },
        ],
    });
});

test('get entities suggests server properties and changes operator types', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'get-entities-default');
    const list = editor.locator('#conditions-list');
    const property = list.locator('ha-ws-property-combobox');
    await property.getByRole('combobox').fill('friendly');
    await expect(property.locator('[role="option"]')).toContainText([
        'attributes.friendly_name',
    ]);
    await list.getByLabel('Operator').selectOption('jsonata');
    await expect(property).toHaveAttribute('disabled');
    await expect(list.locator('ha-ws-typed-input')).toHaveJSProperty(
        'type',
        'jsonata',
    );
    await done(editor);
    expect(await exportNode(editor, 'get-entities-default')).toMatchObject({
        rules: [
            {
                condition: 'state_object',
                property: '',
                logic: 'jsonata',
                value: '',
                valueType: 'jsonata',
            },
        ],
    });
});

test('get entities keeps the value when the operator changes its type', async ({
    editor,
}) => {
    await openNode(editor, 'get-entities-default');
    const list = editor.locator('#conditions-list');
    await list.locator('ha-ws-typed-input input').fill('5');
    await list.getByLabel('Operator').selectOption('lt');
    await done(editor);
    expect(await exportNode(editor, 'get-entities-default')).toMatchObject({
        rules: [{ logic: 'lt', value: '5', valueType: 'num' }],
    });
});

test('get entities aligns its converted rows', async ({ editor }) => {
    await expectFullWidth(editor, 'get-entities-default', '#output_location', [
        '#node-input-name',
        '#node-input-outputType',
    ]);
    await expectAligned(editor, ['#node-input-outputLocation']);
});

test('get entities property suggestions follow the server', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'get-entities-default');
    const property = editor.locator('#conditions-list ha-ws-property-combobox');
    await expect(property).toHaveJSProperty('serverId', 'e2e-server');
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');
    await expect(property).toHaveJSProperty('serverId', 'e2e-server-other');
});
