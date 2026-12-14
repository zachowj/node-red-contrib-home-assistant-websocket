import { expect } from '@playwright/test';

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

test('saves target, For, If State and output edits', async ({ editor }) => {
    const id = 'events-state-empty-values';
    await seedCommsStores(editor);
    await openNode(editor, id);

    const targets = editor.locator('ha-ws-target-list');
    await targets.getByRole('button', { name: 'Add substring' }).click();
    await targets.getByRole('textbox').fill('kitchen');
    await targets.getByRole('button', { name: 'Add entity' }).click();
    const entity = targets.locator('ha-ws-entity-selector');
    await entity.locator('.field').click();
    await entity
        .locator('[role="option"]')
        .filter({ hasText: 'Front door' })
        .first()
        .click();

    const forRow = editor.locator('#events-state-for');
    await forRow.getByRole('textbox').fill('5');
    await forRow
        .getByRole('combobox', { name: 'For units' })
        .selectOption('hours');

    const outputs = editor.locator('ha-ws-output-properties');
    await outputs.getByRole('button', { name: 'Add' }).click();
    await outputs
        .getByRole('combobox', { name: 'Property' })
        .last()
        .fill('elapsed');

    await editor.locator('#node-input-ifStateOperator').selectOption('gt');
    await editor
        .locator('#node-input-ifState + .red-ui-typedInput-container input')
        .first()
        .fill('21');

    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        entities: {
            entity: ['binary_sensor.front_door'],
            substring: ['kitchen'],
            regex: [],
        },
        for: '5',
        forType: 'num',
        forUnits: 'hours',
        ifState: '21',
        ifStateOperator: 'gt',
        outputs: 2,
        outputProperties: [
            {
                property: 'elapsed',
                propertyType: 'msg',
                value: '',
                valueType: 'str',
            },
        ],
    });
});

test('the target list follows the server row', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'events-state-default');
    const field = editor.locator('ha-ws-target-list .field');
    await expect(field).toContainText('Kitchen temperature');

    // the listener on the server row is attached late, to skip the first fill
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');

    await expect(field).toContainText('sensor.kitchen_temperature');
    await expect(field).not.toContainText('Kitchen temperature');
});

test('converted controls align with the name row', async ({ editor }) => {
    await openNode(editor, 'events-state-default');
    await expectAligned(editor, ['#node-input-for .typed-input-container']);
});

test('the Node-RED rows end where the lib rows do', async ({ editor }) => {
    await expectFullWidth(
        editor,
        'events-state-default',
        'ha-ws-compound-field .group',
        ['#node-input-name'],
    );
});

test('the If State clear button ends the row, clear of its label', async ({
    editor,
}) => {
    await openNode(editor, 'events-state-text-values');
    const row = '.form-row:has(#node-input-ifState)';
    const rowBox = await box(editor, row);
    const select = await box(editor, '#node-input-ifStateOperator');
    const clear = await box(editor, '#clearIfState');

    expect(clear.x).toBeGreaterThan(select.x + select.width);
    expect(clear.x + clear.width).toBeLessThanOrEqual(
        rowBox.x + rowBox.width + 1,
    );
});

test.describe('mixed tray', () => {
    // Fonts differ between machines, so the baseline is the browser job's.
    // See docs/guide/editor-components.md for how to update it.
    test.skip(!process.env.CI, 'screenshot baseline is compared in CI only');
    // Tall enough that the whole tray is in view
    test.use({ viewport: { width: 1280, height: 2400 } });

    test('keeps its lib and Node-RED rows lined up', async ({ editor }) => {
        await seedCommsStores(editor);
        await openNode(editor, 'events-state-text-values');
        // Node-RED's own pop-ups would cover the top of the tray
        await editor.addStyleTag({
            content: '#red-ui-notifications { display: none !important; }',
        });
        await expect(editor.locator('#dialog-form')).toHaveScreenshot(
            'events-state-tray.png',
            { maxDiffPixelRatio: 0.01 },
        );
    });
});
