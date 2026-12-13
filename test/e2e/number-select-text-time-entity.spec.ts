import { expect, type Page } from '@playwright/test';

import { SERVER_ID } from './env';
import {
    done,
    expectAligned,
    expectFullWidth,
    exportNode,
    openNode,
    test,
} from './helpers/editor';

const NODES = ['number', 'select', 'text', 'time-entity'] as const;

const valueRow = (page: Page) => page.locator('#value-row');
const availableRow = (page: Page) => page.locator('#available-row');

async function pickType(page: Page, inputId: string, type: string) {
    const types = page.locator(`#${inputId} .type-select`);
    await types.getByRole('button').click();
    await types.locator(`[role="option"][data-value="${type}"]`).click();
}

/** Tells the editor which companion version the server runs. */
async function setCompanionVersion(page: Page, version: string) {
    await page.waitForFunction(() =>
        (window as any).e2eComms.topics.includes('homeassistant/integration/#'),
    );
    await page.evaluate(
        ({ serverId, version }) => {
            (window as any).e2eComms.socket.dispatchEvent(
                new MessageEvent('message', {
                    data: JSON.stringify([
                        {
                            topic: `homeassistant/integration/${serverId}`,
                            data: { version },
                        },
                    ]),
                }),
            );
        },
        { serverId: SERVER_ID, version },
    );
}

for (const node of NODES) {
    test(`${node}: saves what the user picks and types`, async ({ editor }) => {
        const id = `${node}-set`;
        await openNode(editor, id);
        await pickType(editor, 'node-input-value', 'flow');
        await editor.locator('#node-input-value input').fill('a.c');
        await pickType(editor, 'node-input-available', 'msg');
        await editor.locator('#node-input-available input').fill('ok');
        const outputs = editor.locator('ha-ws-output-properties');
        await outputs.getByRole('button', { name: 'Add' }).click();
        await outputs
            .getByRole('combobox', { name: 'Property' })
            .last()
            .fill('x');

        await done(editor);

        expect(await exportNode(editor, id)).toMatchObject({
            value: 'a.c',
            valueType: 'flow',
            available: 'ok',
            availableType: 'msg',
            inputs: 1,
            outputProperties: [
                { property: 'payload', valueType: 'value' },
                { property: 'previousValue', valueType: 'previousValue' },
                { property: 'x', propertyType: 'msg' },
            ],
        });
    });

    test(`${node}: shows the value and available rows only in set mode`, async ({
        editor,
    }) => {
        const id = `${node}-default`;
        await openNode(editor, id);
        await expect(valueRow(editor)).toBeHidden();
        await expect(availableRow(editor)).toBeHidden();

        await editor.locator('#node-input-mode').selectOption('set');
        await expect(valueRow(editor)).toBeVisible();
        await expect(availableRow(editor)).toBeVisible();

        await done(editor);
        expect((await exportNode(editor, id)).inputs).toBe(1);
    });

    test(`${node}: keeps the converted rows aligned`, async ({ editor }) => {
        await openNode(editor, `${node}-set`);
        await expectAligned(editor, [
            '#node-input-value .typed-input-container',
            '#node-input-available .typed-input-container',
        ]);
    });

    test(`${node}: uses the full width of the tray`, async ({ editor }) => {
        await expectFullWidth(editor, `${node}-set`, '#value-row .group', [
            '#node-input-name',
            '#node-input-btn-entityConfig-add',
            '#node-input-mode',
        ]);
    });
}

test('warns when the companion is too old for the stored available type', async ({
    editor,
}) => {
    await setCompanionVersion(editor, '1.0.0');
    const alert = editor.locator('#availableCompanionAlert');

    // the default, bool true, works with any companion
    await openNode(editor, 'number-set');
    await expect(alert).toBeHidden();
    await pickType(editor, 'node-input-available', 'msg');
    await expect(alert).toBeVisible();
    await done(editor);
    expect(
        await editor.evaluate(
            () => (window as any).RED.nodes.node('number-set').valid,
        ),
    ).toBe(false);

    // a stored type, read from the hidden type input as the tray opens
    await openNode(editor, 'number-flow');
    await expect(alert).toBeVisible();
});
