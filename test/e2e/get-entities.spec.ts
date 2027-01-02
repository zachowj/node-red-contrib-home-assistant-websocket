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

/** Adds a condition of that type to the root group. */
async function addCondition(conditions: Locator, type: string) {
    await conditions.getByRole('button', { name: '+ Add Condition' }).click();
    await conditions.getByRole('menuitem', { name: type, exact: true }).click();
}

test('get entities saves added conditions and the result count', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'get-entities-default');
    const conditions = editor.locator('#get-entities-conditions');
    await addCondition(conditions, 'Entity being tested');
    await conditions.locator('ha-ws-typed-input input').fill('on');
    await addCondition(conditions, 'Area');
    await conditions.locator('ha-ws-typed-input input').nth(1).fill('Kitchen');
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
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'trigger_entity',
                    state: 'new',
                    property: 'state',
                    operator: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
                {
                    condition: 'area',
                    property: 'aliases',
                    operator: 'is',
                    values: [{ value: 'Kitchen', valueType: 'str' }],
                },
            ],
        },
    });
});

test('get entities starts a new node with no conditions', async ({
    editor,
}) => {
    expect(
        await editor.evaluate(
            () =>
                (RED.nodes.getType('ha-get-entities') as any).defaults
                    .conditions.value,
        ),
    ).toEqual({ condition: 'and', conditions: [] });
});

test('get entities converts the rules of an older node', async ({ editor }) => {
    await seedCommsStores(editor);
    await editor.evaluate(() => {
        const [config] = RED.nodes.createExportableNodeSet([
            RED.nodes.node('get-entities-default'),
        ]);
        const old = { ...config, conditions: undefined };
        RED.nodes.import([
            {
                ...old,
                id: 'get-entities-old',
                version: 2,
                rules: [
                    {
                        condition: 'floor_registry',
                        property: 'name',
                        logic: 'is',
                        value: 'Upstairs',
                        valueType: 'str',
                    },
                    {
                        condition: 'state_object',
                        property: 'state',
                        logic: 'is',
                        value: 'on',
                        valueType: 'str',
                    },
                ],
            },
        ]);
    });
    // As a double click does: a node opened unselected is upgraded from inside
    // its tray, which closes and reopens while openNode waits on it
    await editor.evaluate(() => {
        const node = RED.nodes.node('get-entities-old');
        RED.workspaces.show(node.z);
        RED.view.select({ nodes: [node] });
    });
    await openNode(editor, 'get-entities-old');
    await done(editor);

    const node = await exportNode(editor, 'get-entities-old');
    expect(node).not.toHaveProperty('rules');
    expect(node).toMatchObject({
        version: 3,
        upgradeNotices: [],
        conditions: {
            condition: 'and',
            conditions: [
                { condition: 'trigger_entity', property: 'state' },
                { condition: 'floor', property: 'name' },
            ],
        },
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
    const conditions = editor.locator('#get-entities-conditions');
    await addCondition(conditions, 'Entity being tested');
    const property = conditions.locator('ha-ws-property-combobox');
    await expect(property).toHaveJSProperty('serverId', 'e2e-server');
    await property.getByRole('combobox').fill('friendly');
    await expect(property.locator('[role="option"]')).toContainText([
        'attributes.friendly_name',
    ]);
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
