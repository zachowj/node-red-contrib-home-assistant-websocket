import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'fs';
import path from 'path';

import {
    expectConfigRoundTrip,
    exportNode,
    openConfig,
    seedCommsStores,
    test,
} from './helpers/editor';

// Config nodes aren't on a flow tab, so round-trip.spec.ts doesn't open them
const configs: { id: string; type: string }[] = JSON.parse(
    readFileSync(path.join(__dirname, 'fixtures/entity-config.json'), 'utf-8'),
).filter((node: { type: string }) => node.type === 'ha-entity-config');

for (const pass of ['empty', 'seeded']) {
    test(`entity configs round-trip, ${pass} comms stores`, async ({
        editor,
    }) => {
        test.setTimeout(60_000 + configs.length * 10_000);
        if (pass === 'seeded') await seedCommsStores(editor);

        for (const { id, type } of configs) {
            await test.step(id, () => expectConfigRoundTrip(editor, id, type));
        }
    });
}

const form = (page: Page) => page.locator('ha-ws-entity-config-form');

async function update(page: Page) {
    await page.locator('#node-config-dialog-ok').click();
    await expect(page.locator('#node-config-dialog-ok')).toHaveCount(0);
}

/** Validates the node again, as with no tray open, as Node-RED does on load. */
const isValid = (page: Page, id: string) =>
    page.evaluate((id) => {
        const { RED } = window as any;
        const node = RED.nodes.node(id);
        RED.editor.validateNode(node);
        return node.valid as boolean;
    }, id);

test('what is typed and picked in the form is saved', async ({ editor }) => {
    await openConfig(editor, 'config-sensor');
    const select = (id: string) =>
        form(editor).locator(`[data-field="${id}"] ha-ws-select`);
    const pick = async (id: string, name: string) => {
        await select(id).getByRole('button').click();
        await select(id).getByRole('option', { name, exact: true }).click();
    };
    await pick('device_class', 'temperature');
    await expect(select('unit_of_measurement')).toContainText('°C');
    await pick('unit_of_measurement', 'K');
    await form(editor)
        .locator('[data-field="last_reset"] input')
        .fill('2026-03-04T05:06');
    await update(editor);

    expect(await exportNode(editor, 'config-sensor')).toMatchObject({
        haConfig: expect.arrayContaining([
            { property: 'device_class', value: 'temperature' },
            { property: 'unit_of_measurement', value: 'K' },
            {
                property: 'last_reset',
                value: await editor.evaluate(() =>
                    new Date('2026-03-04T05:06').toISOString(),
                ),
            },
        ]),
    });
});

test('an invalid entity ID marks the config invalid', async ({ editor }) => {
    expect(await isValid(editor, 'config-switch')).toBe(true);
    await openConfig(editor, 'config-switch');
    await form(editor)
        .locator('[data-field="object_id"] input')
        .fill('Not an ID');
    await update(editor);

    expect(await isValid(editor, 'config-switch')).toBe(false);
});

test('a select without options is invalid with and without its tray open', async ({
    editor,
}) => {
    await openConfig(editor, 'config-select');
    const options = form(editor).locator('ha-ws-editable-list');
    await options.getByRole('button', { name: 'Remove' }).first().click();
    await options.getByRole('button', { name: 'Remove' }).first().click();
    await update(editor);

    // As Node-RED marked it when the tray's Update validated it
    expect(
        await editor.evaluate(
            () => (window as any).RED.nodes.node('config-select').valid,
        ),
    ).toBe(false);
    expect(await isValid(editor, 'config-select')).toBe(false);
});
