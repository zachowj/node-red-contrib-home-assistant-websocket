import { expect, Locator } from '@playwright/test';

import {
    done,
    expectAligned,
    expectFullWidth,
    exportNode,
    openNode,
    pickOption,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

/** Picks an option of the `ha-ws-select` with that label. */
async function pick(list: Locator, label: string, option: string) {
    await list
        .getByRole('button', { name: new RegExp(`^${label}: `) })
        .first()
        .click();
    await list.getByRole('option', { name: option, exact: true }).click();
}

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
    await pick(list, 'Area Property', 'name');
    await list
        .locator('ha-ws-typed-input')
        .nth(1)
        .locator('input')
        .fill('Downstairs');
    await pickOption(editor, '#node-input-outputType', 'split');
    await expect(editor.locator('#output_location')).toBeHidden();
    await pickOption(editor, '#node-input-outputType', 'random');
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
    await pick(list, 'Operator', 'JSONata');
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
    await receiveData(editor);
    await openNode(editor, 'get-entities-default');
    const list = editor.locator('#conditions-list');
    await list.locator('ha-ws-typed-input input').fill('5');
    await pick(list, 'Operator', '<');
    await done(editor);
    expect(await exportNode(editor, 'get-entities-default')).toMatchObject({
        rules: [{ logic: 'lt', value: '5', valueType: 'num' }],
    });
});

test('get entities keeps a stored type it does not offer when the operator changes', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'get-entities-unknown');
    await pick(editor.locator('#conditions-list'), 'Operator', '!=');
    await done(editor);
    const { rules } = await exportNode(editor, 'get-entities-unknown');
    expect(rules).toContainEqual(
        expect.objectContaining({ logic: 'is_not', valueType: 'mystery' }),
    );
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

test('get entities shows the rows of each output type', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'get-entities-default');
    const rows = {
        empty: editor.locator('#node-input-outputEmptyResults'),
        count: editor.locator('#node-input-outputResultsCount'),
        location: editor.locator('#output_location'),
    };
    for (const [type, shown] of [
        ['array', ['empty', 'location']],
        ['count', ['location']],
        ['random', ['count', 'location']],
        ['split', []],
    ] as const) {
        await pickOption(editor, '#node-input-outputType', type);
        for (const [name, row] of Object.entries(rows)) {
            await expect(row, `${type}: ${name}`).toBeVisible({
                visible: (shown as readonly string[]).includes(name),
            });
        }
    }
});

test('get entities saves the rules left after one is removed', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'get-entities-registries');
    const list = editor.locator('#conditions-list');
    await list.getByRole('button', { name: 'Remove' }).nth(1).click();
    await done(editor);
    const { rules } = await exportNode(editor, 'get-entities-registries');
    expect(rules.map((rule: { condition: string }) => rule.condition)).toEqual([
        'device_registry',
        'floor_registry',
        'label_registry',
    ]);
});

test('get entities requires a whole result count only for random output', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'get-entities-default');
    const count = editor.locator('#node-input-outputResultsCount');
    await pickOption(editor, '#node-input-outputType', 'random');
    await count.locator('input').fill('1.5');
    await count.locator('input').press('Tab');
    await expect(count).toHaveClass(/input-error/);
    await pickOption(editor, '#node-input-outputType', 'array');
    await expect(count).not.toHaveClass(/input-error/);
    await pickOption(editor, '#node-input-outputType', 'random');
    await expect(count).toHaveClass(/input-error/);
    await done(editor);
    expect(
        await editor.evaluate(
            () => (RED.nodes.node('get-entities-default') as any).valid,
        ),
    ).toBe(false);
});
