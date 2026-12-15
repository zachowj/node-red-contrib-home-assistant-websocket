import { expect, type Page } from '@playwright/test';

import {
    box,
    done,
    expectAligned,
    expectFullWidth,
    exportNode,
    openNode,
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
        id: 'current-state-default',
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

        if (node.id === 'current-state-default') {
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

test('the If State clear button ends the row, clear of its label', async ({
    editor,
}) => {
    await openNode(editor, 'poll-state-jsonata');
    const row = '.form-row:has(#node-input-ifState)';
    const rowBox = await box(editor, row);
    const select = await box(editor, '#node-input-ifStateOperator');
    const clear = await box(editor, '#clearIfState');

    expect(clear.x).toBeGreaterThan(select.x + select.width);
    expect(clear.x + clear.width).toBeLessThanOrEqual(
        rowBox.x + rowBox.width + 1,
    );
});
