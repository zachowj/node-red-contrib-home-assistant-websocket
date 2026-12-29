import { expect, Page } from '@playwright/test';

import {
    mockDeviceRoutes,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

/** The nodes whose tray holds controls that show a server's data. */
const NODES = [
    'action-targets',
    'current-state-if-state',
    'device-default',
    'events-calendar-default',
    'events-state-tree',
    'get-entities-types',
    'get-history-default',
    'poll-state-default',
    'time-custom-property',
    'trigger-state-conditions',
    'trigger-state-custom-outputs',
    'wait-until-default',
    'zone-many',
];

/** The server each control of the tray is on, shadow roots included. */
function serverIds(page: Page): Promise<Record<string, string[]>> {
    return page.evaluate(() => {
        const found: Record<string, Set<string>> = {};
        const walk = (root: ParentNode) => {
            for (const element of root.querySelectorAll<any>('*')) {
                // a list only passes it to its rows
                const list = element.localName === 'ha-ws-editable-list';
                if ('serverId' in element && !list) {
                    (found[element.localName] ??= new Set()).add(
                        element.serverId,
                    );
                }
                if (element.shadowRoot) walk(element.shadowRoot);
            }
        };
        walk(document.querySelector('#dialog-form')!);
        return Object.fromEntries(
            Object.entries(found).map(([tag, ids]) => [tag, [...ids]]),
        );
    });
}

async function expectAllOn(page: Page, serverId: string) {
    await expect(async () => {
        const found = await serverIds(page);
        expect(Object.keys(found)).not.toHaveLength(0);
        expect(found).toEqual(
            Object.fromEntries(
                Object.keys(found).map((tag) => [tag, [serverId]]),
            ),
        );
    }).toPass({ timeout: 5000 });
}

for (const id of NODES) {
    test(`${id}: every control follows the server row`, async ({ editor }) => {
        await mockDeviceRoutes(editor);
        await seedCommsStores(editor);
        await openNode(editor, id);
        await expectAllOn(editor, 'e2e-server');

        // the listener on the server row is attached late, to skip the first fill
        await editor.waitForTimeout(600);
        await editor
            .locator('#node-input-server')
            .selectOption('e2e-server-other');

        await expectAllOn(editor, 'e2e-server-other');
    });
}

test('a node without a server gets one, and its controls follow', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await editor.evaluate(() => {
        const source = RED.nodes.node('current-state-if-state');
        const [config] = RED.nodes.createExportableNodeSet([source]);
        RED.nodes.import([{ ...config, id: 'no-server', server: '' }]);
    });
    await openNode(editor, 'no-server');

    const server = await editor.locator('#node-input-server').inputValue();
    expect(server).toMatch(/^e2e-server/);
    await expectAllOn(editor, server);
});
