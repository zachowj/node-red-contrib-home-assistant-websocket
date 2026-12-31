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

test('saves target, For, condition and output edits', async ({ editor }) => {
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

    const conditions = editor.locator('ha-ws-conditions-editor');
    await conditions.getByRole('button', { name: '+ Add Condition' }).click();
    await conditions
        .getByRole('menuitem', { name: 'Triggering entity' })
        .click();
    await conditions
        .getByRole('combobox', { name: 'Operator', exact: true })
        .selectOption('gt');
    await conditions.locator('ha-ws-typed-input input').fill('21');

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
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'trigger_entity',
                    state: 'new',
                    property: 'state',
                    operator: 'gt',
                    values: [{ value: '21', valueType: 'str' }],
                },
            ],
        },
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

test.describe('mixed tray', () => {
    // Fonts differ between machines, so the baseline is the browser job's.
    // See docs/contributing/editor-components.md for how to update it.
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

// TODO: Remove in version 2.0
test('unchecking the pre-1.0 For removes the option and its checkbox', async ({
    editor,
}) => {
    const id = 'events-state-text-values';
    const checkbox = editor.getByRole('checkbox', { name: 'Use pre-1.0 For' });

    await openNode(editor, 'events-state-default');
    await expect(checkbox).toBeHidden();
    await done(editor);

    await openNode(editor, id);
    await expect(checkbox).toBeChecked();
    await checkbox.uncheck();
    await done(editor);
    expect(await exportNode(editor, id)).not.toHaveProperty('pre1For');

    await openNode(editor, id);
    await expect(checkbox).toBeHidden();
});
