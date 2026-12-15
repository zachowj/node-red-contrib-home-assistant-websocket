import { expect, type Page } from '@playwright/test';

import {
    done,
    expectFullWidth,
    exportNode,
    openNode,
    test,
} from './helpers/editor';

const outputs = (page: Page) => page.locator('ha-ws-output-properties');

for (const [id, controls] of [
    [
        'update-config-default',
        ['#node-input-name', '#node-input-btn-entityConfig-add'],
    ],
    [
        'webhook-default',
        [
            '#node-input-name',
            '#refresh',
            '#node-input-btn-exposeAsEntityConfig-add',
        ],
    ],
    [
        'button-default',
        ['#node-input-name', '#node-input-btn-entityConfig-add'],
    ],
    // a switch hides the list until it sends on changes
    [
        'switch-all-types',
        ['#node-input-name', '#node-input-btn-entityConfig-add'],
    ],
] as const) {
    test(`${id}: uses the full width of the tray`, async ({ editor }) => {
        await expectFullWidth(editor, id, 'ha-ws-output-properties', controls);
    });
}

// each node's own value types, added to a new output
for (const [id, valueType] of [
    ['update-config-default', 'jsonata'],
    ['webhook-default', 'params'],
    ['button-default', 'entity'],
    ['switch-all-types', 'entityState'],
] as const) {
    test(`${id}: saves an added output`, async ({ editor }) => {
        await openNode(editor, id);
        const before = (await exportNode(editor, id))
            .outputProperties as unknown[];
        await outputs(editor).getByRole('button', { name: 'Add' }).click();
        await outputs(editor)
            .getByRole('combobox', { name: 'Property' })
            .last()
            .fill('x');
        const types = outputs(editor)
            .locator('ha-ws-typed-input')
            .last()
            .locator('.type-select');
        await types.getByRole('button').click();
        await types
            .locator(`[role="option"][data-value="${valueType}"]`)
            .click();
        await done(editor);

        expect((await exportNode(editor, id)).outputProperties).toMatchObject([
            ...(before as object[]),
            { property: 'x', propertyType: 'msg', valueType },
        ]);
    });
}

test('switch: shows the outputs only when it sends on changes', async ({
    editor,
}) => {
    await openNode(editor, 'switch-default');
    await expect(outputs(editor)).toBeHidden();

    await editor.locator('#node-input-outputOnStateChange').check();
    await expect(outputs(editor)).toBeVisible();
});

for (const type of ['ha-button', 'ha-switch']) {
    test(`${type}: a new node outputs the entity state as a string`, async ({
        editor,
    }) => {
        const defaults = await editor.evaluate(
            (type) =>
                (window as any).RED.nodes.getType(type).defaults
                    .outputProperties.value,
            type,
        );
        expect(defaults).toContainEqual(
            expect.objectContaining({
                valueType: 'entityState',
                value: 'string',
            }),
        );
    });
}

test('update-config: an unavailable type name stays inside its box', async ({
    editor,
}) => {
    await openNode(editor, 'update-config-unknown-types');

    const overlaps = await outputs(editor)
        .locator('ha-ws-typed-input')
        .evaluateAll((typedInputs) =>
            typedInputs.flatMap((typed) => {
                const box = typed.shadowRoot!.querySelector(
                    '.typed-input-container',
                )!;
                const boxRight = box.getBoundingClientRect().right;
                const children = [...box.children].filter(
                    (child) => child.getBoundingClientRect().width > 0,
                );
                return children.flatMap((child, index) => {
                    const right = child.getBoundingClientRect().right;
                    const next = children[index + 1]?.getBoundingClientRect();
                    // 1px of border and rounding
                    return right > (next ? next.left : boxRight) + 1
                        ? [child.className]
                        : [];
                });
            }),
        );

    expect(overlaps).toStrictEqual([]);
});
