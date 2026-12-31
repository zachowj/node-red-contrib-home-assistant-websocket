import { expect } from '@playwright/test';

import { done, exportNode, openNode, test } from './helpers/editor';

test('gives an events: state copy that Node-RED imports', async ({
    editor,
}) => {
    const id = 'trigger-state-default';
    await openNode(editor, id);

    await editor.locator('#node-input-debugEnabled input').setChecked(true);
    await editor
        .getByRole('button', { name: 'Create Events: state copy' })
        .click();

    const dialog = editor.locator('ha-ws-diagnostics-dialog');
    await expect(dialog.locator('li')).toContainText([
        'import it',
        'Wires are not copied',
        'no debug option',
        'failedComparators',
        'msg.data',
    ]);
    const flow = JSON.parse(await dialog.locator('textarea').inputValue());
    expect(flow).toHaveLength(1);

    await dialog.getByRole('button', { name: 'Close' }).click();
    await done(editor);

    await editor.evaluate((nodes) => {
        const { RED } = window as any;
        RED.view.importNodes(JSON.stringify(nodes), { generateIds: false });
    }, flow);
    // importing leaves the node on the mouse, to be placed
    const chart = await editor.locator('#red-ui-workspace-chart').boundingBox();
    await editor.mouse.move(chart!.x + 400, chart!.y + 400);
    await editor.mouse.down();
    await editor.mouse.up();

    expect(await exportNode(editor, flow[0].id)).toMatchObject({
        type: 'server-state-changed',
        server: 'e2e-server',
        outputs: 2,
        outputOnlyOnStateChange: false,
        entities: { entity: ['sensor.kitchen_temperature'] },
    });
    // the imported node is complete: Node-RED marks none of it invalid
    expect(
        await editor.evaluate(
            (nodeId) => (window as any).RED.nodes.node(nodeId).valid,
            flow[0].id,
        ),
    ).toBe(true);
    // opening it and pressing Done changes nothing
    const before = await exportNode(editor, flow[0].id);
    await openNode(editor, flow[0].id);
    await done(editor);
    expect(await exportNode(editor, flow[0].id)).toStrictEqual(before);
});
