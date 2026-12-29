import { expect, type Page } from '@playwright/test';

import {
    done,
    expectFullWidth,
    exportNode,
    openNode,
    receiveData,
    test,
} from './helpers/editor';

declare const RED: any;

const outputs = (page: Page) => page.locator('ha-ws-output-properties');
const webhookIdInput = (page: Page) =>
    page.getByRole('textbox', { name: 'ID', exact: true });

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
        await receiveData(editor);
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
    await receiveData(editor);
    await openNode(editor, 'switch-default');
    await expect(outputs(editor)).toBeHidden();

    await editor.locator('#node-input-outputOnStateChange input').check();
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

// Node-RED over plain HTTP on another host has no clipboard API
for (const api of ['with', 'without'] as const) {
    test(`webhook: copies the URL ${api} the clipboard API`, async ({
        editor,
    }) => {
        await receiveData(editor);
        await editor
            .context()
            .grantPermissions(['clipboard-read', 'clipboard-write']);
        await openNode(editor, 'webhook-default');
        const id = await webhookIdInput(editor).inputValue();
        await editor.evaluate((api) => {
            (window as any).realClipboard = navigator.clipboard;
            if (api === 'without') {
                Object.defineProperty(navigator, 'clipboard', {
                    value: undefined,
                });
            }
        }, api);

        await editor.locator('#copyId').click();

        await expect
            .poll(() =>
                editor.evaluate(() => (window as any).realClipboard.readText()),
            )
            .toBe(`https://<ip>:<port>/api/webhook/${id}`);
        await expect(webhookIdInput(editor)).toHaveValue(id);
    });
}

test('webhook: refresh gives a new id', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'webhook-default');
    const field = webhookIdInput(editor);
    const before = await field.inputValue();

    await editor.locator('#refresh').click();
    await expect(field).not.toHaveValue(before);
    await expect(field).toHaveValue(/^[A-Za-z0-9]{32}$/);
});

for (const change of ['refreshed', 'typed'] as const) {
    test(`webhook: saves a ${change} id`, async ({ editor }) => {
        await receiveData(editor);
        await openNode(editor, 'webhook-default');
        const field = webhookIdInput(editor);
        const before = await field.inputValue();
        if (change === 'typed') {
            await field.fill('my-webhook');
        } else {
            await editor.locator('#refresh').click();
            await expect(field).not.toHaveValue(before);
        }
        const id = await field.inputValue();
        await done(editor);

        expect((await exportNode(editor, 'webhook-default')).webhookId).toBe(
            id,
        );
    });
}

for (const [name, field] of [
    ['an id', 'id'],
    ['a method', 'methods'],
] as const) {
    test(`webhook: a node saved without ${name} is invalid`, async ({
        editor,
    }) => {
        await receiveData(editor);
        await openNode(editor, 'webhook-default');
        if (field === 'id') {
            await webhookIdInput(editor).fill('');
        } else {
            await editor.locator('#node-input-method_post input').uncheck();
            await editor.locator('#node-input-method_put input').uncheck();
        }
        await done(editor);

        expect(
            await editor.evaluate(
                () => (window as any).RED.nodes.node('webhook-default').valid,
            ),
        ).toBe(false);
    });
}

test('webhook: marks the methods until one is picked', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'webhook-default');
    const post = editor.locator('#node-input-method_post input');
    const put = editor.locator('#node-input-method_put input');
    const marked = editor.locator(
        'div.input-error:has(#node-input-method_post)',
    );
    await expect(marked).toHaveCount(0);

    await post.uncheck();
    await put.uncheck();
    await expect(marked).toHaveCount(1);

    await editor.locator('#node-input-method_get input').check();
    await post.check();
    await expect(marked).toHaveCount(0);
});

for (const [name, works, type, message] of [
    ['says the URL was copied', true, 'success', 'Copied to clipboard'],
    [
        'says the URL could not be copied',
        false,
        'error',
        'Unable to copy to the clipboard',
    ],
] as const) {
    test(`webhook: ${name}`, async ({ editor }) => {
        await receiveData(editor);
        await openNode(editor, 'webhook-default');
        // the clipboard API and its fallback both answer as told
        await editor.evaluate((works) => {
            navigator.clipboard.writeText = async () => {
                if (!works) throw new Error('NotAllowedError');
            };
            document.execCommand = () => works;
        }, works);
        await editor.locator('#copyId').click();
        await expect(
            editor.locator(`.red-ui-notification-${type}`),
        ).toContainText(message);
    });
}

test('update-config: keeps "Add new" picked in the entity config row', async ({
    editor,
}) => {
    await editor.evaluate(() => {
        const [config] = RED.nodes.createExportableNodeSet([
            RED.nodes.node('update-config-default'),
        ]);
        RED.nodes.import([
            { ...config, id: 'update-config-add', entityConfig: '_ADD_' },
        ]);
    });
    await openNode(editor, 'update-config-add');

    await expect(editor.locator('#node-input-entityConfig')).toHaveValue(
        '_ADD_',
    );
});
