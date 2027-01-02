import { expect, Page } from '@playwright/test';

import { done, test } from './helpers/editor';

// Opening an outdated node that isn't selected on the workspace, as from search
// or the configuration list, upgrades it from `oneditprepare`

declare const RED: any;

/**
 * Makes the type's tray slow to build after its `oneditprepare`, and records the
 * calls of it and of the trays' `show`.
 */
function slowTray(page: Page, type: string) {
    return page.evaluate((type) => {
        const log: string[] = [];
        (window as any).e2eTray = log;

        const definition = RED.nodes.getType(type);
        const prepare = definition.oneditprepare;
        definition.oneditprepare = function (this: unknown) {
            prepare.call(this);
            log.push('prepare');
            // longer than Node-RED takes to close a tray
            const end = Date.now() + 500;
            while (Date.now() < end);
        };

        const show = RED.tray.show;
        RED.tray.show = (options: any) => {
            const onShow = options.show;
            options.show = () => {
                onShow?.call(options);
                log.push('show');
            };
            show(options);
        };
    }, type);
}

const trayLog = (page: Page): Promise<string[]> =>
    page.evaluate(() => (window as any).e2eTray);

const version = (page: Page, id: string): Promise<number> =>
    page.evaluate((id) => RED.nodes.node(id).version, id);

/** Makes the node one of an older or newer release. */
const setVersion = (page: Page, id: string, version: number) =>
    page.evaluate(
        ({ id, version }) => {
            RED.nodes.node(id).version = version;
        },
        { id, version },
    );

const edit = (page: Page, id: string) =>
    page.evaluate((id) => RED.editor.edit(RED.nodes.node(id)), id);

test('opening an outdated node upgrades it and shows its tray', async ({
    editor: page,
}) => {
    await setVersion(page, 'api-default', 0);
    await slowTray(page, 'ha-api');

    await edit(page, 'api-default');

    await expect
        .poll(() => trayLog(page))
        .toEqual(['prepare', 'show', 'prepare', 'show']);
    expect(await version(page, 'api-default')).toBe(1);
    await done(page);
});

test('a node that cannot be upgraded keeps its tray open', async ({
    editor: page,
}) => {
    await setVersion(page, 'api-default', 99);
    await slowTray(page, 'ha-api');

    await edit(page, 'api-default');

    await expect.poll(() => trayLog(page)).toEqual(['prepare', 'show']);
    await done(page);
    // and it was not opened again
    expect(await trayLog(page)).toEqual(['prepare', 'show']);
    expect(await version(page, 'api-default')).toBe(99);
});

test('opening an outdated config node upgrades it and closes its dialog', async ({
    editor: page,
}) => {
    const id = 'config-binary-sensor';
    const current = await version(page, id);
    await setVersion(page, id, 0);
    await slowTray(page, 'ha-entity-config');

    await page.evaluate(
        (id) => RED.editor.editConfig('', 'ha-entity-config', id),
        id,
    );

    await expect.poll(() => trayLog(page)).toEqual(['prepare', 'show']);
    await expect(page.locator('#node-config-dialog-ok')).toHaveCount(0);
    expect(await version(page, id)).toBe(current);
});

// `versionCheck` converts the selected `ha-entity` as its tray opens
test('the tray of a node replaced as it opens closes', async ({
    editor: page,
}) => {
    await page.evaluate(() => {
        const [node] = RED.nodes.import([
            {
                id: 'old-entity',
                type: 'ha-entity',
                z: RED.workspaces.active(),
                server: 'e2e-server',
                version: 2,
                name: 'old',
                entityType: 'sensor',
                config: [],
                state: 'payload',
                stateType: 'msg',
                attributes: [],
                outputProperties: [],
                x: 100,
                y: 100,
                wires: [[]],
            },
        ]).nodes;
        RED.view.select({ nodes: [node] });
    });
    await slowTray(page, 'ha-entity');

    await edit(page, 'old-entity');

    await expect.poll(() => trayLog(page)).toEqual(['prepare', 'show']);
    await expect(page.locator('#node-dialog-ok')).toHaveCount(0);
});
