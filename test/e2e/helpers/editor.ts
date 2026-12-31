import type { NodeIssue } from '@ha-websocket/editor-components/components/HaSidebar/HaIssueList';
import { expect, Page, test as base } from '@playwright/test';

import type { ServerConnection } from '../../../src/types/home-assistant';
import { SERVER_ID } from '../env';
import { seedData, seedDeviceRoutes } from '../seed';

declare const RED: any;

export const test = base.extend<{ editor: Page }>({
    // A loaded Node-RED editor. An uncaught page error fails the test, as does
    // an `onedit*` handler that throws: Node-RED only logs those.
    editor: async ({ page }, use) => {
        const errors = watchErrors(page);
        await recordComms(page);
        await loadEditor(page);
        await use(page);
        expect(errors).toEqual([]);
    },
});

/**
 * Collects the page's uncaught errors, and the `onedit*` handler errors and
 * leaked code editors that Node-RED only logs. Empty the array to start afresh.
 */
export function watchErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error.stack)));
    page.on('console', (message) => {
        // the second is Node-RED's, for a code editor that wasn't destroyed
        if (/^onedit\w+ |monaco models left behind/.test(message.text())) {
            errors.push(message.text());
        }
    });
    return errors;
}

/** Loads (or reloads) the editor and waits until the flows are in. */
export async function loadEditor(page: Page): Promise<void> {
    await page.goto(process.env.E2E_BASE_URL as string);
    await page.waitForFunction(
        (id) => !!(window as any).RED?.nodes?.node(id),
        SERVER_ID,
    );
    await expect(page.locator('#red-ui-loading-progress')).toBeHidden();
}

/**
 * Keeps hold of the editor's comms socket, so the seeded pass can deliver
 * messages through Node-RED's own routing to the editor's subscribers.
 */
export async function recordComms(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const comms: {
            socket?: WebSocket;
            topics: string[];
            received: string[];
        } = { topics: [], received: [] };
        (window as any).e2eComms = comms;
        window.WebSocket = class extends WebSocket {
            constructor(url: string | URL, protocols?: string | string[]) {
                super(url, protocols);
                this.addEventListener('message', ({ data }) => {
                    for (const { topic } of [JSON.parse(data)].flat()) {
                        if (topic) comms.received.push(topic);
                    }
                });
            }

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

/** Waits for the editor, which subscribes one topic at a time, on timers. */
async function subscribed(page: Page, types: string[]): Promise<void> {
    await page.waitForFunction(
        (types) =>
            types.every((type) =>
                (window as any).e2eComms.topics.includes(
                    `homeassistant/${type}/#`,
                ),
            ),
        types,
    );
}

/** Pushes registry data into the editor's comms stores (the seeded pass). */
export async function seedCommsStores(page: Page): Promise<void> {
    const data = seedData();
    await subscribed(page, Object.keys(data));
    await publishComms(page, data);
}

/** Answers the device node's admin routes with the seeded thermometer's. */
export async function mockDeviceRoutes(page: Page): Promise<void> {
    for (const [route, data] of Object.entries(seedDeviceRoutes())) {
        await page.route(`**/homeassistant/${route}/**`, (request) =>
            request.fulfill({ json: { success: true, data } }),
        );
    }
}

/**
 * Gives the editor an empty set of entities for the server: enough for a tray
 * to unlock, with nothing to pick. `seedCommsStores` does this and more.
 */
export async function receiveData(
    page: Page,
    serverId = SERVER_ID,
): Promise<void> {
    await subscribed(page, ['entities']);
    await publishComms(page, { entities: {} }, serverId);
}

/**
 * Delivers one comms message per topic type to the editor, as the test server
 * would. The editor must have subscribed to those types.
 */
async function publishComms(
    page: Page,
    data: Record<string, unknown>,
    serverId = SERVER_ID,
): Promise<void> {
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
        { data, serverId },
    );
}

/** Tells the editor which companion version the server runs. */
export async function setCompanionVersion(
    page: Page,
    version: string,
): Promise<void> {
    await subscribed(page, ['integration']);
    await publishComms(page, { integration: { version } });
}

/** Delivers a server's connection status, as its retained topic would. */
export async function publishConnection(
    page: Page,
    connection: ServerConnection,
    serverId = SERVER_ID,
): Promise<void> {
    // What the server sends on subscribing would otherwise replace this
    await page.waitForFunction(
        (topic) => (window as any).e2eComms.received.includes(topic),
        `homeassistant/connection/${serverId}`,
    );
    await publishComms(page, { connection }, serverId);
}

export interface SeedIssue {
    nodeId: string;
    issues: NodeIssue[];
    notices?: { id: string; message: string }[];
}

/** Delivers the server's issue list, which replaces the one before it. */
export async function publishIssues(
    page: Page,
    issues: SeedIssue[],
): Promise<void> {
    // The server answers the subscription with its own list, which would
    // otherwise replace this one
    await page.waitForFunction(() =>
        (window as any).e2eComms.received.includes('homeassistant/issues'),
    );
    await page.evaluate(
        (issues) => {
            (window as any).e2eComms.socket.dispatchEvent(
                new MessageEvent('message', {
                    data: JSON.stringify([
                        { topic: 'homeassistant/issues', data: issues },
                    ]),
                }),
            );
        },
        issues.map((issue) => ({ notices: [], ...issue })),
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

/** Opens the node's edit tray and waits until it has finished building. */
export async function openNode(page: Page, id: string): Promise<void> {
    await page.evaluate(
        (id) =>
            new Promise<void>((resolve) => {
                // The tray calls `show` once `oneditprepare` has run, which
                // can be late: credentials are fetched first
                const show = RED.tray.show;
                RED.tray.show = (options: any) => {
                    RED.tray.show = show;
                    const onShow = options.show;
                    options.show = (...args: unknown[]) => {
                        onShow?.apply(options, args);
                        resolve();
                    };
                    show(options);
                };
                const node = RED.nodes.node(id);
                RED.workspaces.show(node.z);
                RED.editor.edit(node);
            }),
        id,
    );
}

/** Opens a config node's edit dialog. */
export async function openConfig(page: Page, id: string): Promise<void> {
    await page.evaluate((id) => {
        const node = RED.nodes.node(id);
        RED.editor.editConfig('', node.type, node.id);
    }, id);
    await expect(page.locator('#node-config-dialog-ok')).toBeVisible();
}

export async function expectTrayClosed(page: Page): Promise<void> {
    await expect(page.locator('#node-dialog-ok')).toHaveCount(0);
}

/** Opens a config node, presses Done, and verifies its config and flow stay clean. */
export async function expectConfigRoundTrip(
    page: Page,
    id: string,
    type: string,
): Promise<void> {
    expect(
        await page.evaluate((id) => {
            const node = RED.nodes.node(id);
            return RED.nodes.getType(node.type) && node.type;
        }, id),
    ).toBe(type);
    expect(await page.evaluate(() => RED.nodes.dirty())).toBe(false);
    const before = await exportNode(page, id);

    await openConfig(page, id);
    await expectNoRawKeys(page);
    await expectShowWhenFields(page, '#node-config-dialog-edit-form');
    await page.locator('#node-config-dialog-ok').click();
    await expect(page.locator('#node-config-dialog-ok')).toHaveCount(0);

    expect(await exportNode(page, id)).toStrictEqual(before);
    expect(await page.evaluate(() => RED.nodes.dirty())).toBe(false);
}

/**
 * Each `data-show-when` rule of the open dialog names one of its fields. A
 * typo would otherwise only leave the row shown.
 */
async function expectShowWhenFields(page: Page, form: string): Promise<void> {
    const unknown = await page.locator(form).evaluate((form) =>
        [...form.querySelectorAll<HTMLElement>('[data-show-when]')]
            .map((row) => row.dataset.showWhen as string)
            .filter((rule) => {
                const [id] = rule.replace(/^!/, '').split('=');
                return !form.querySelector(`#${CSS.escape(id)}`);
            }),
    );
    expect(unknown, 'data-show-when rules without a field').toEqual([]);
}

/**
 * A translation key that shows as text in the open edit dialog, shadow roots
 * included: `RED._` returns the key of a string it doesn't have. The lib
 * components' keys show without their prefix.
 */
export async function expectNoRawKeys(page: Page): Promise<void> {
    const raw = await page.evaluate(() => {
        const key =
            /(^|\s)((home-assistant|ha-[a-z-]+|server-(events|state-changed)|api-[a-z-]+|trigger-state|poll-state|config-server|editor-components)\.[a-z_]+\.[\w-]+|(common|conditions|fieldForm|targets|picker|typedInput|menu|list|outputProperties)\.[a-z]+[\w-]*)/i;
        const found: string[] = [];
        const check = (text: string | null) => {
            if (text && key.test(text)) found.push(text.trim());
        };
        const walk = (node: Node) => {
            if (node instanceof HTMLStyleElement) return;
            if (node instanceof HTMLScriptElement) return;
            if (node.nodeType === Node.TEXT_NODE) check(node.textContent);
            if (node instanceof Element) {
                for (const name of ['placeholder', 'title', 'aria-label']) {
                    check(node.getAttribute(name));
                }
                if (node.shadowRoot) walk(node.shadowRoot);
            }
            node.childNodes.forEach(walk);
        };
        document.querySelectorAll('.red-ui-tray').forEach(walk);
        return found;
    });
    expect(raw, 'translation keys shown as text').toEqual([]);
}

/** Press Done and wait for the tray to go. */
export async function done(page: Page): Promise<void> {
    await page.locator('#node-dialog-ok').click();
    await expectTrayClosed(page);
}

/**
 * The round-trip check: open a node, press Done, and nothing has changed, in
 * the node or in the flow.
 */
export async function expectRoundTrip(
    page: Page,
    id: string,
    type: string,
): Promise<void> {
    // A type that failed to load would round-trip untouched
    expect(
        await page.evaluate((id) => {
            const node = RED.nodes.node(id);
            return RED.nodes.getType(node.type) && node.type;
        }, id),
    ).toBe(type);
    expect(await page.evaluate(() => RED.nodes.dirty())).toBe(false);
    const before = await exportNode(page, id);

    await openNode(page, id);
    await expectNoRawKeys(page);
    await expectShowWhenFields(page, '#dialog-form');
    await page.locator('#node-dialog-ok').click();
    await expectTrayClosed(page);

    expect(await exportNode(page, id)).toStrictEqual(before);
    expect(await page.evaluate(() => RED.nodes.dirty())).toBe(false);
}

export const box = async (page: Page, selector: string) =>
    (await page.locator(selector).first().boundingBox())!;

/** Each control starts where the name field does and is as tall. */
export async function expectAligned(page: Page, selectors: string[]) {
    // Node-RED's input, or the one inside a lib row
    const name = await box(
        page,
        ':is(input#node-input-name, #node-input-name input)',
    );
    for (const selector of selectors) {
        const control = await box(page, selector);
        expect(Math.abs(control.x - name.x), selector).toBeLessThanOrEqual(1);
        expect(control.height, selector).toBe(name.height);
    }
}

/** Picks an option of a lib select row by its text, as the user does. */
export async function pickOption(page: Page, row: string, name: string) {
    await page.locator(`${row} button`).click();
    await page.locator(row).getByRole('option', { name, exact: true }).click();
}

/**
 * The rows Node-RED draws itself end where the lib rows do, also once the tray
 * is dragged wider.
 */
export async function expectFullWidth(
    page: Page,
    id: string,
    libRow: string,
    controls: readonly string[],
) {
    await openNode(page, id);
    // as when the tray is dragged wider
    await page
        .locator('#dialog-form')
        .evaluate((form) => (form.style.width = '900px'));
    const lib = await box(page, libRow);
    for (const selector of controls) {
        const control = await box(page, selector);
        expect(
            Math.abs(control.x + control.width - lib.x - lib.width),
            selector,
        ).toBeLessThanOrEqual(1);
    }
}

/**
 * An open `ha-ws-dialog`, by its title. The element and not its `dialog` role:
 * the content is slotted, which a locator doesn't count as inside the latter.
 */
export const libDialog = (page: Page, name: string) =>
    page
        .locator('ha-ws-dialog')
        .filter({ has: page.getByRole('dialog', { name }) });
