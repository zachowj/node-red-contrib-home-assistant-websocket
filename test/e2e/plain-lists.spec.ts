import { expect, Page } from '@playwright/test';

import {
    done,
    exportNode,
    openConfig,
    openNode,
    receiveData,
    test,
} from './helpers/editor';

/** Imports a copy of a fixture node holding these values. */
function copyNode(page: Page, source: string, id: string, values: object) {
    return page.evaluate(
        ({ source, id, values }) => {
            const [config] = RED.nodes.createExportableNodeSet([
                RED.nodes.node(source),
            ]);
            RED.nodes.import([{ ...config, ...values, id }]);
        },
        { source, id, values },
    );
}

for (const type of ['sensor', 'binary-sensor']) {
    test(`${type}: reorders, removes and keeps attributes as typed`, async ({
        editor,
    }) => {
        const id = `${type}-attributes`;
        await copyNode(editor, `${type}-default`, id, {
            attributes: [
                { property: 'first', value: '1', valueType: 'num' },
                { property: 'second', value: 'payload', valueType: 'msg' },
                { property: 'third', value: 'x', valueType: 'str' },
            ],
        });
        await openNode(editor, id);
        const list = editor.locator('#attributes');
        const rows = list.locator('li.row');
        await expect(rows).toHaveCount(3);

        await rows.nth(1).locator('.handle').press('Alt+ArrowUp');
        await rows.nth(2).getByRole('button', { name: 'Remove' }).click();
        await list.getByRole('button', { name: 'Add' }).click();
        await expect(rows.nth(2).locator('input').first()).toHaveValue('');
        await rows.nth(0).locator('input').first().fill('  spaced  ');

        await done(editor);

        expect((await exportNode(editor, id)).attributes).toEqual([
            { property: '  spaced  ', value: 'payload', valueType: 'msg' },
            { property: 'first', value: '1', valueType: 'num' },
            { property: '', value: '', valueType: 'str' },
        ]);
    });
}

test('config-server: keeps state booleans as typed', async ({ editor }) => {
    const id = 'config-server-round-trip';
    await openConfig(editor, id);
    await editor.locator('#config-settings summary').click();
    const list = editor.locator('#ha-boolean-list');
    const rows = list.locator('li.row');
    const count = await rows.count();
    const stored = (await exportNode(editor, id)).ha_boolean as string[];

    await rows.first().getByRole('button', { name: 'Remove' }).click();
    await list.getByRole('button', { name: 'Add' }).click();
    await rows.last().locator('input').fill('  padded  ');
    await list.getByRole('button', { name: 'Add' }).click();
    await list.getByRole('button', { name: 'Add' }).click();
    await rows.last().locator('input').fill(stored[1]);
    await expect(rows).toHaveCount(count + 2);
    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);

    expect((await exportNode(editor, id)).ha_boolean).toEqual([
        ...stored.slice(1),
        '  padded  ',
        '',
        stored[1],
    ]);
});

test('sentence: keeps a row of spaces and a repeat', async ({ editor }) => {
    await receiveData(editor);
    const id = 'sentence-spaces';
    await copyNode(editor, 'sentence-list', id, {
        sentences: ['one', '  ', '', 'one'],
    });
    await openNode(editor, id);
    await expect(editor.locator('#sentences li.row')).toHaveCount(4);
    await done(editor);

    expect((await exportNode(editor, id)).sentences).toEqual([
        'one',
        '  ',
        'one',
    ]);
});

test('tag: drops repeated device ids', async ({ editor }) => {
    await receiveData(editor);
    const id = 'tag-devices';
    await copyNode(editor, 'tag-lists', id, {
        devices: ['a', ' ', 'b', 'a'],
    });
    await openNode(editor, id);
    await expect(editor.locator('#devices li.row')).toHaveCount(4);
    await done(editor);

    expect((await exportNode(editor, id)).devices).toEqual(['a', 'b']);
});
