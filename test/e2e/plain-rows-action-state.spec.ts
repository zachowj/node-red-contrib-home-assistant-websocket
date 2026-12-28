import { expect } from '@playwright/test';

import { box, openNode, test } from './helpers/editor';

/** The action and state nodes, and how many config-node pickers each tray has. */
const NODES = [
    ['action-default', 1],
    ['api-http-post', 1],
    ['current-state-default', 1],
    ['fire-event-default', 1],
    ['get-entities-default', 1],
    ['get-history-equals', 1],
    ['poll-state-default', 2],
    ['render-template-default', 1],
    ['update-config-default', 2],
    ['wait-until-default', 1],
] as const;

const LIB_ROWS = [
    'ha-ws-text-field',
    'ha-ws-number-field',
    'ha-ws-checkbox',
    'ha-ws-select-field',
]
    .map((tag) => `#dialog-form ${tag}[id^="node-input-"]`)
    .join(', ');

for (const [id, pickers] of NODES) {
    test(`${id}: its plain rows are lib rows that line up`, async ({
        editor,
    }) => {
        await openNode(editor, id);
        // as when the tray is dragged wider
        await editor
            .locator('#dialog-form')
            .evaluate((form) => (form.style.width = '900px'));

        // Node-RED draws only the config-node pickers, and the label of the
        // template editor
        await expect(
            editor.locator(
                '#dialog-form label[for^="node-input-"]:not([for="node-input-template"])',
            ),
        ).toHaveCount(pickers);

        const name = await box(editor, '#node-input-name');
        const nameInput = await box(editor, '#node-input-name input');
        for (const row of await editor.locator(LIB_ROWS).all()) {
            if (!(await row.isVisible())) continue;
            const rowId = (await row.getAttribute('id'))!;
            const { x, width } = (await row.boundingBox())!;
            expect(Math.abs(x - name.x), rowId).toBeLessThanOrEqual(1);
            expect(
                Math.abs(x + width - name.x - name.width),
                rowId,
            ).toBeLessThanOrEqual(1);
            if ((await row.getAttribute('type')) === 'checkbox') continue;
            // its control starts where the name field's does
            const control = (await row
                .locator('input, button')
                .first()
                .boundingBox())!;
            expect(
                Math.abs(control.x - nameInput.x),
                rowId,
            ).toBeLessThanOrEqual(1);
        }
        // and so does a config-node picker's row
        const server = await box(editor, 'label[for="node-input-server"] + *');
        expect(Math.abs(server.x - nameInput.x)).toBeLessThanOrEqual(1);
        expect(
            Math.abs(server.x + server.width - name.x - name.width),
        ).toBeLessThanOrEqual(1);
    });
}
