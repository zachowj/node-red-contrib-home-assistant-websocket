import { expect, type Page } from '@playwright/test';

import {
    done,
    expectAligned,
    expectFullWidth,
    exportNode,
    openNode,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

const nodes = [
    {
        id: 'poll-state-default',
        entity: '#node-input-entityId',
        typedInput: '#node-input-updateInterval',
        row: '#poll-state-updateInterval .group',
    },
    {
        // Has a condition For applies to, so the For row shows
        id: 'current-state-for',
        entity: '#node-input-entity_id',
        typedInput: '#node-input-for',
        row: '#for-row .group',
    },
] as const;

async function pickEntity(
    page: Page,
    selector: string,
    label: string,
): Promise<void> {
    const entity = page.locator(selector);
    await entity.locator('.field').click();
    await entity
        .locator('[role="option"]')
        .filter({ hasText: label })
        .first()
        .click();
}

for (const node of nodes) {
    test(`${node.id}: saves a picked entity and typed value`, async ({
        editor,
    }) => {
        await seedCommsStores(editor);
        await openNode(editor, node.id);
        await pickEntity(editor, node.entity, 'Front door');
        const typeSelect = editor.locator(`${node.typedInput} .type-select`);
        const value = node.id === 'poll-state-default' ? '15' : 'duration';

        if (node.id === 'current-state-for') {
            await typeSelect.getByRole('button').click();
            await typeSelect
                .locator('[role="option"][data-value="flow"]')
                .click();
        }
        await editor.locator(`${node.typedInput} input`).fill(value);
        await done(editor);

        const exported = await exportNode(editor, node.id);
        expect(exported).toMatchObject(
            node.id === 'poll-state-default'
                ? {
                      entityId: 'binary_sensor.front_door',
                      updateInterval: '15',
                      updateIntervalType: 'num',
                  }
                : {
                      entity_id: 'binary_sensor.front_door',
                      for: 'duration',
                      forType: 'flow',
                  },
        );
    });

    test(`${node.id}: entity picker follows the server row`, async ({
        editor,
    }) => {
        await seedCommsStores(editor);
        await openNode(editor, node.id);
        const field = editor.locator(`${node.entity} .field`);
        await expect(field).toContainText('Kitchen temperature');

        // The server row's listener is attached after Node-RED fills the form.
        await editor.waitForTimeout(600);
        await editor
            .locator('#node-input-server')
            .selectOption('e2e-server-other');

        await expect(field).toContainText('sensor.kitchen_temperature');
        await expect(field).not.toContainText('Kitchen temperature');
    });

    test(`${node.id}: converted controls align with the name row`, async ({
        editor,
    }) => {
        await openNode(editor, node.id);
        await expectAligned(editor, [
            `${node.entity} .field`,
            `${node.typedInput} .typed-input-container`,
        ]);
    });

    test(`${node.id}: name row spans the full tray width`, async ({
        editor,
    }) => {
        await expectFullWidth(editor, node.id, node.row, ['#node-input-name']);
    });
}

test.describe('poll state conditions', () => {
    const editorId = '#poll-state-conditions';

    async function addCondition(editor: Page, type: string): Promise<void> {
        const conditions = editor.locator(editorId);
        await conditions
            .getByRole('button', { name: '+ Add Condition' })
            .click();
        await conditions.getByRole('menuitem', { name: type }).click();
    }

    test('offers its condition and value types', async ({ editor }) => {
        await receiveData(editor);
        await openNode(editor, 'poll-state-default');
        const conditions = editor.locator(editorId);
        await conditions
            .getByRole('button', { name: '+ Add Condition' })
            .click();
        await expect(conditions.getByRole('menuitem')).toHaveText([
            'Node entity',
            'Entity State',
            'Context',
            'JSONata',
        ]);
        await conditions.getByRole('menuitem', { name: 'Node entity' }).click();

        // no current or previous state to choose
        await expect(
            conditions.getByRole('combobox', { name: 'State' }),
        ).toHaveCount(0);
        await conditions
            .locator('ha-ws-typed-input .type-select')
            .getByRole('button')
            .click();
        const types = await conditions
            .locator('ha-ws-typed-input [role="option"]')
            .evaluateAll((options) =>
                options.map((o) => o.getAttribute('data-value')),
            );
        expect(types).toEqual([
            'str',
            'num',
            'bool',
            'jsonata',
            'flow',
            'global',
            'entity',
        ]);
    });

    test('has two labelled outputs once there is a condition', async ({
        editor,
    }) => {
        const id = 'poll-state-default';
        await seedCommsStores(editor);
        await openNode(editor, id);
        await addCondition(editor, 'Node entity');
        await editor.locator(`${editorId} ha-ws-typed-input input`).fill('on');
        await done(editor);

        expect(await exportNode(editor, id)).toMatchObject({
            outputs: 2,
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
                ],
            },
        });
        const labels = await editor.evaluate((id) => {
            const node = (window as any).RED.nodes.node(id);
            return [0, 1].map((i) => node._def.outputLabels.call(node, i));
        }, id);
        expect(labels).toEqual(['conditions pass', 'conditions fail']);
    });

    test('keeps two outputs for a disabled condition and one for none', async ({
        editor,
    }) => {
        const id = 'poll-state-jsonata';
        await openNode(editor, id);
        const conditions = editor.locator(editorId);
        await conditions.evaluate((el: any) => {
            el.conditions = {
                condition: 'and',
                conditions: [
                    { condition: 'jsonata', expression: '1', enabled: false },
                ],
            };
        });
        await done(editor);
        expect(await exportNode(editor, id)).toMatchObject({ outputs: 2 });

        await openNode(editor, id);
        await conditions.evaluate((el: any) => {
            el.conditions = { condition: 'and', conditions: [] };
        });
        await done(editor);
        expect(await exportNode(editor, id)).toMatchObject({ outputs: 1 });
    });

    test('Node entity property suggestions follow the entity picker', async ({
        editor,
    }) => {
        await seedCommsStores(editor);
        await openNode(editor, 'poll-state-default');
        await addCondition(editor, 'Node entity');
        const property = editor.locator(`${editorId} ha-ws-property-combobox`);
        const nodeEntityId = () =>
            editor
                .locator(editorId)
                .evaluate((el: any) => el.nodeEntityId as string);
        await expect(property).toBeVisible();
        expect(await nodeEntityId()).toBe('sensor.kitchen_temperature');

        await pickEntity(editor, '#node-input-entityId', 'Front door');

        expect(await nodeEntityId()).toBe('binary_sensor.front_door');
    });
});

test.describe('current state conditions', () => {
    const editorId = '#current-state-conditions';

    async function addCondition(editor: Page, type: string): Promise<void> {
        const conditions = editor.locator(editorId);
        await conditions
            .getByRole('button', { name: '+ Add Condition' })
            .click();
        await conditions.getByRole('menuitem', { name: type }).click();
    }

    // The sources of the condition's first typed input
    async function typeOptions(editor: Page): Promise<(string | null)[]> {
        const input = editor.locator(`${editorId} ha-ws-typed-input`).first();
        await input.locator('.type-select').getByRole('button').click();
        const types = await input
            .locator('[role="option"]')
            .evaluateAll((options) =>
                options.map((o) => o.getAttribute('data-value')),
            );
        await input.locator('.type-select').getByRole('button').click();
        return types;
    }

    test('offers msg as a value type', async ({ editor }) => {
        await receiveData(editor);
        await openNode(editor, 'current-state-default');
        const conditions = editor.locator(editorId);
        await conditions
            .getByRole('button', { name: '+ Add Condition' })
            .click();
        await expect(conditions.getByRole('menuitem')).toHaveText([
            'Node entity',
            'Entity State',
            'Context',
            'JSONata',
        ]);
        await conditions.getByRole('menuitem', { name: 'Node entity' }).click();

        expect(await typeOptions(editor)).toEqual([
            'msg',
            'str',
            'num',
            'bool',
            'jsonata',
            'flow',
            'global',
            'entity',
        ]);
    });

    test('offers msg as a Context source', async ({ editor }) => {
        await receiveData(editor);
        await openNode(editor, 'current-state-default');
        await addCondition(editor, 'Context');

        expect(await typeOptions(editor)).toEqual(['flow', 'global', 'msg']);
    });

    test('has two labelled outputs while there is a condition', async ({
        editor,
    }) => {
        const id = 'current-state-default';
        await openNode(editor, id);
        const conditions = editor.locator(editorId);
        await conditions.evaluate((el: any) => {
            el.conditions = {
                condition: 'and',
                conditions: [
                    { condition: 'jsonata', expression: '1', enabled: false },
                ],
            };
        });
        await done(editor);

        expect(await exportNode(editor, id)).toMatchObject({ outputs: 2 });
        const labels = await editor.evaluate((id) => {
            const node = (window as any).RED.nodes.node(id);
            return [0, 1].map((i) => node._def.outputLabels.call(node, i));
        }, id);
        expect(labels).toEqual(['conditions pass', 'conditions fail']);

        await openNode(editor, id);
        await conditions.evaluate((el: any) => {
            el.conditions = { condition: 'and', conditions: [] };
        });
        await done(editor);
        expect(await exportNode(editor, id)).toMatchObject({ outputs: 1 });
    });

    test('shows For only where it applies, keeping its value', async ({
        editor,
    }) => {
        await receiveData(editor);
        const id = 'current-state-default';
        await openNode(editor, id);
        const forRow = editor.locator('#for-row');
        const conditions = editor.locator(editorId);
        const operator = conditions.getByRole('combobox', {
            name: 'Operator',
            exact: true,
        });
        await expect(forRow).toBeHidden();

        await addCondition(editor, 'Node entity');
        await expect(forRow).toBeVisible();
        await editor.locator('#node-input-for input').fill('7');
        await operator.selectOption('gt');
        await expect(forRow).toBeHidden();
        await done(editor);
        expect(await exportNode(editor, id)).toMatchObject({ for: '7' });

        await openNode(editor, id);
        await expect(forRow).toBeHidden();
        await operator.selectOption('is');
        await expect(forRow).toBeVisible();
        await expect(editor.locator('#node-input-for input')).toHaveValue('7');
    });

    test('Node entity property suggestions follow the entity picker', async ({
        editor,
    }) => {
        await seedCommsStores(editor);
        await openNode(editor, 'current-state-default');
        await addCondition(editor, 'Node entity');
        const nodeEntityId = () =>
            editor
                .locator(editorId)
                .evaluate((el: any) => el.nodeEntityId as string);
        expect(await nodeEntityId()).toBe('sensor.kitchen_temperature');

        await pickEntity(editor, '#node-input-entity_id', 'Front door');

        expect(await nodeEntityId()).toBe('binary_sensor.front_door');
    });
});
