import { expect } from '@playwright/test';

import {
    done,
    expectAligned,
    expectFullWidth,
    exportNode,
    openNode,
    pickOption,
    test,
} from './helpers/editor';

async function pickType(
    page: import('@playwright/test').Page,
    inputId: string,
    type: string,
) {
    const types = page.locator(`#${inputId} .type-select`);
    await types.getByRole('button').click();
    await types.locator(`[role="option"][data-value="${type}"]`).click();
}

for (const [id, type] of [
    ['sensor-default', 'ha-sensor'],
    ['binary-sensor-default', 'ha-binary-sensor'],
] as const) {
    test(`${type}: saves a new attribute and typed state`, async ({
        editor,
    }) => {
        await openNode(editor, id);

        await pickType(editor, 'node-input-state', 'flow');
        await editor.locator('#node-input-state input').fill('a.b');
        await pickType(editor, 'node-input-available', 'msg');
        await editor
            .locator('#node-input-available input')
            .fill('payload.available');

        await pickOption(editor, '#node-input-inputOverride', 'merge');

        const attributes = editor.locator('#attributes');
        await attributes.getByRole('button', { name: 'Add' }).click();
        const row = attributes.locator('li.row').last();
        await row.locator('input').first().fill('temperature');
        const typed = row.locator('ha-ws-typed-input');
        const typeSelect = typed.locator('.type-select');
        await typeSelect.getByRole('button').click();
        await typeSelect.locator('[role="option"][data-value="num"]').click();
        await typed.locator('input').fill('21');

        await done(editor);

        const saved = await exportNode(editor, id);
        expect(saved).toMatchObject({
            state: 'a.b',
            stateType: 'flow',
            available: 'payload.available',
            availableType: 'msg',
            inputOverride: 'merge',
        });
        expect(saved.attributes).toEqual([
            { property: 'temperature', value: '21', valueType: 'num' },
        ]);
    });

    test(`${type}: keeps converted rows aligned`, async ({ editor }) => {
        await openNode(editor, id);
        await expect(editor.locator('#node-input-state')).toBeVisible();
        await expect(editor.locator('#node-input-available')).toBeVisible();
        await expect(editor.locator('#attributes')).toBeVisible();
        await expect(editor.locator('ha-ws-output-properties')).toBeVisible();
        await expectAligned(editor, [
            '#node-input-mode button',
            '#node-input-state .typed-input-container',
            '#node-input-available .typed-input-container',
            '#node-input-inputOverride button',
        ]);
    });

    test(`${type}: uses the full width of the tray`, async ({ editor }) => {
        await expectFullWidth(editor, id, 'ha-ws-output-properties', [
            '#node-input-name input',
            '#node-input-btn-entityConfig-add',
            '#node-input-mode button',
            '#node-input-inputOverride button',
        ]);
    });
}

for (const [id, type] of [
    ['sensor-default', 'ha-sensor'],
    ['binary-sensor-default', 'ha-binary-sensor'],
] as const) {
    test(`${type}: get mode shows only the output properties`, async ({
        editor,
    }) => {
        await openNode(editor, id);
        const setOnly = [
            '#node-input-state',
            '#node-input-available',
            '#attributes',
            '#node-input-inputOverride',
        ];

        await pickOption(editor, '#node-input-mode', 'get');
        for (const selector of setOnly) {
            await expect(editor.locator(selector)).toBeHidden();
        }
        const outputs = editor.locator('ha-ws-output-properties');
        await outputs.getByRole('button', { name: 'Add' }).click();
        const types = outputs.locator('.type-select').last();
        await types.getByRole('button').click();
        await types.locator('[role="option"][data-value="value"]').click();

        await done(editor);

        expect(await exportNode(editor, id)).toMatchObject({
            mode: 'get',
            inputs: 1,
            outputProperties: [{ valueType: 'value' }],
        });
    });
}

for (const [id, type] of [
    ['sensor-default', 'ha-sensor'],
    ['binary-sensor-default', 'ha-binary-sensor'],
] as const) {
    test(`${type}: listen mode has no input and can be exposed`, async ({
        editor,
    }) => {
        await openNode(editor, id);
        const exposeAs = editor.locator('#exposed-as-row');
        await expect(exposeAs).toBeHidden();

        await pickOption(editor, '#node-input-mode', 'listen for changes');
        await expect(exposeAs).toBeVisible();
        await expect(editor.locator('#node-input-state')).toBeHidden();
        await expect(editor.locator('#node-input-inputOverride')).toBeHidden();
        await expect(editor.locator('ha-ws-output-properties')).toBeVisible();

        await done(editor);

        expect(await exportNode(editor, id)).toMatchObject({
            mode: 'listen',
            inputs: 0,
        });
    });
}

for (const [id, type] of [
    ['sensor-default', 'ha-sensor'],
    ['binary-sensor-default', 'ha-binary-sensor'],
] as const) {
    test(`${type}: a node without a mode opens in set mode`, async ({
        editor,
    }) => {
        await editor.evaluate((id) => {
            delete (window as any).RED.nodes.node(id).mode;
        }, id);
        await openNode(editor, id);

        await expect(editor.locator('#node-input-mode button')).toHaveText(
            'set',
        );
        for (const selector of [
            '#node-input-state',
            '#node-input-available',
            '#attributes',
            '#node-input-inputOverride',
        ]) {
            await expect(editor.locator(selector)).toBeVisible();
        }
        const outputs = editor.locator('ha-ws-output-properties');
        await outputs.getByRole('button', { name: 'Add' }).click();
        const types = outputs.locator('.type-select').last();
        await types.getByRole('button').click();
        // set mode offers the sent data, not the entity's value
        await expect(
            types.locator('[role="option"][data-value="value"]'),
        ).toHaveCount(0);
        await types.locator('[role="option"][data-value="data"]').click();

        await done(editor);

        expect(await exportNode(editor, id)).toMatchObject({
            mode: 'set',
            inputs: 1,
            outputProperties: [{ valueType: 'data' }],
        });
    });
}

for (const [id, type] of [
    ['sensor-default', 'ha-sensor'],
    ['binary-sensor-default', 'ha-binary-sensor'],
] as const) {
    test(`${type}: follows the mode it is switched to, after a save too`, async ({
        editor,
    }) => {
        const outputs = editor.locator('ha-ws-output-properties');
        const types = outputs.locator('.type-select').last();
        const option = (value: string) =>
            types.locator(`[role="option"][data-value="${value}"]`);
        const expectOffers = async (offered: string, missing: string) => {
            await types.getByRole('button').click();
            await expect(option(offered)).toBeVisible();
            await expect(option(missing)).toHaveCount(0);
            await option(offered).click();
        };
        const state = editor.locator('#node-input-state');

        await openNode(editor, id);
        await pickOption(editor, '#node-input-mode', 'listen for changes');
        await outputs.getByRole('button', { name: 'Add' }).click();
        await expectOffers('value', 'data');
        await done(editor);
        expect((await exportNode(editor, id)).inputs).toBe(0);

        await openNode(editor, id);
        await expect(state).toBeHidden();
        await expect(editor.locator('#exposed-as-row')).toBeVisible();
        await expectOffers('value', 'data');

        await pickOption(editor, '#node-input-mode', 'set');
        await expect(state).toBeVisible();
        await expect(editor.locator('#exposed-as-row')).toBeHidden();
        // a row keeps the type it has, so a new one shows what set mode offers
        await outputs.getByRole('button', { name: 'Add' }).click();
        await expectOffers('data', 'value');
        await done(editor);

        expect(await exportNode(editor, id)).toMatchObject({
            mode: 'set',
            inputs: 1,
            outputProperties: [{ valueType: 'value' }, { valueType: 'data' }],
        });
    });
}
