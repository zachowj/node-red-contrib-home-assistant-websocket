import { expect, type Page } from '@playwright/test';

import { test } from './helpers/editor';

declare const RED: any;

/** Whether Node-RED marks the node invalid with this `data` saved on it. */
function isValid(page: Page, id: string, data: string, dataType: string) {
    return page.evaluate(
        ({ id, data, dataType }) => {
            const node = RED.nodes.node(id);
            Object.assign(node, { data, dataType });
            RED.editor.validateNode(node);
            return node.valid;
        },
        { id, data, dataType },
    );
}

for (const id of ['action-default', 'api-default', 'fire-event-default']) {
    test(`${id}: flags data that doesn't fit its type`, async ({ editor }) => {
        // the fixture as saved, so that a `false` below is down to `data`
        expect(await isValid(editor, id, '', 'jsonata')).toBe(true);

        expect(await isValid(editor, id, '{"a": }', 'json')).toBe(false);
        expect(await isValid(editor, id, '{"a": ', 'jsonata')).toBe(false);
        expect(
            await isValid(
                editor,
                id,
                '{"brightness_pct": {{payload}}}',
                'json',
            ),
        ).toBe(true);
    });
}
