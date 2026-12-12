import { expect, Page, test as base } from '@playwright/test';

import { SERVER_ID } from '../env';
import { seedData } from '../seed';

declare const RED: any;

export const test = base.extend<{ editor: Page }>({
    // A loaded Node-RED editor. Any uncaught page error fails the test.
    editor: async ({ page }, use) => {
        const errors: Error[] = [];
        page.on('pageerror', (error) => errors.push(error));
        await recordComms(page);
        await page.goto(process.env.E2E_BASE_URL as string);
        await page.waitForFunction(
            (id) => !!(window as any).RED?.nodes?.node(id),
            SERVER_ID,
        );
        await expect(page.locator('#red-ui-loading-progress')).toBeHidden();
        // Guards against both runs serving the same Node-RED
        expect(await page.evaluate(() => RED.settings.version)).toBe(
            process.env.E2E_NODE_RED_VERSION,
        );
        await use(page);
        expect(errors.map((error) => error.stack)).toEqual([]);
    },
});

/**
 * Keeps hold of the editor's comms socket, so the seeded pass can deliver
 * messages through Node-RED's own routing to the editor's subscribers.
 */
async function recordComms(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const comms: { socket?: WebSocket; topics: string[] } = { topics: [] };
        (window as any).e2eComms = comms;
        window.WebSocket = class extends WebSocket {
            send(data: string) {
                const { subscribe } = JSON.parse(data);
                if (subscribe) {
                    comms.socket = this;
                    comms.topics.push(subscribe);
                }
                super.send(data);
            }
        };
    });
}

/** Pushes registry data into the editor's comms stores (the seeded pass). */
export async function seedCommsStores(page: Page): Promise<void> {
    const data = seedData();
    // The editor subscribes one topic at a time, on timers
    await page.waitForFunction(
        (types) =>
            types.every((type) =>
                (window as any).e2eComms.topics.includes(
                    `homeassistant/${type}/#`,
                ),
            ),
        Object.keys(data),
    );
    await page.evaluate(
        ({ data, serverId }) => {
            const messages = Object.entries(data).map(([type, payload]) => ({
                topic: `homeassistant/${type}/${serverId}`,
                data: payload,
            }));
            (window as any).e2eComms.socket.dispatchEvent(
                new MessageEvent('message', {
                    data: JSON.stringify(messages),
                }),
            );
        },
        { data, serverId: SERVER_ID },
    );
}

/** The node as it would be written to the flow file. */
export function exportNode(
    page: Page,
    id: string,
): Promise<Record<string, unknown>> {
    return page.evaluate((id) => {
        const set = RED.nodes.createExportableNodeSet([RED.nodes.node(id)]);
        return JSON.parse(
            JSON.stringify(set.find((node: any) => node.id === id)),
        );
    }, id);
}

/** Opens the node's edit tray and waits until `oneditprepare` has run. */
export async function openNode(page: Page, id: string): Promise<void> {
    await page.evaluate(
        (id) =>
            new Promise<void>((resolve) => {
                const node = RED.nodes.node(id);
                const opened = () => {
                    RED.events.off('editor:open', opened);
                    resolve();
                };
                RED.events.on('editor:open', opened);
                RED.workspaces.show(node.z);
                RED.editor.edit(node);
            }),
        id,
    );
    await expect(page.locator('#node-dialog-ok')).toBeVisible();
}

export async function expectTrayClosed(page: Page): Promise<void> {
    await expect(page.locator('#node-dialog-ok')).toHaveCount(0);
}

/**
 * The round-trip check: open a node, press Done, and nothing has changed, in
 * the node or in the flow.
 */
export async function expectRoundTrip(page: Page, id: string): Promise<void> {
    expect(await page.evaluate(() => RED.nodes.dirty())).toBe(false);
    const before = await exportNode(page, id);

    await openNode(page, id);
    await page.locator('#node-dialog-ok').click();
    await expectTrayClosed(page);

    expect(await exportNode(page, id)).toStrictEqual(before);
    expect(await page.evaluate(() => RED.nodes.dirty())).toBe(false);
}
