import { expect, type Page } from '@playwright/test';

import {
    expectConfigRoundTrip,
    exportNode,
    openConfig,
    pickOption,
    seedCommsStores,
    test,
} from './helpers/editor';

declare const RED: {
    nodes: {
        node(id: string): { credentials: { host: string } };
    };
};

const configId = 'config-server-round-trip';
const haBooleanValues = ['open', '', 'Custom', 'YES', 'open'];

for (const pass of ['empty', 'seeded']) {
    test(`config-server round-trip, ${pass} comms stores`, async ({
        editor,
    }) => {
        if (pass === 'seeded') await seedCommsStores(editor);
        await expectConfigRoundTrip(editor, configId, 'server');
    });
}

test('config-server accordion switches sections without changing config', async ({
    editor,
}) => {
    const before = await exportNode(editor, configId);
    await openConfig(editor, configId);

    const items = editor.locator('#ha-server-settings > ha-ws-accordion-item');
    await expect(items).toHaveCount(3);
    const connection = items.nth(0).locator('details');
    const config = items.nth(1).locator('details');
    const ui = items.nth(2).locator('details');
    await expect(connection).toHaveJSProperty('open', true);
    await expect(config).toHaveJSProperty('open', false);
    await expect(ui).toHaveJSProperty('open', false);

    await items.nth(1).locator('summary').click();
    await expect(connection).toHaveJSProperty('open', false);
    await expect(config).toHaveJSProperty('open', true);

    await items.nth(2).locator('summary').click();
    await expect(config).toHaveJSProperty('open', false);
    await expect(ui).toHaveJSProperty('open', true);

    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);
    expect(await exportNode(editor, configId)).toStrictEqual(before);
    expect(await editor.evaluate(() => RED.nodes.dirty())).toBe(false);
});

test('config-server keeps list values and accepts custom host text', async ({
    editor,
}) => {
    await openConfig(editor, configId);

    await expect(
        editor.locator('#ha-server-settings > ha-ws-accordion-item'),
    ).toHaveCount(3);
    const list = editor.locator('#ha-boolean-list');
    await expect(list).toHaveJSProperty('value', haBooleanValues);
    await expect(list).toHaveJSProperty('label', 'State boolean');

    const host = editor.locator('ha-ws-combobox#node-config-input-host');
    const hostInput = host.locator('input');
    await expect(hostInput).toHaveAttribute('aria-label', 'Base URL');
    const customHost = 'http://custom-home-assistant:8123/base';
    await hostInput.fill(customHost);
    await hostInput.press('Tab');
    expect(
        await host.evaluate(
            (element) => (element as HTMLElement & { value: string }).value,
        ),
    ).toBe(customHost);

    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);
    expect(
        await editor.evaluate(
            (id) => RED.nodes.node(id).credentials.host,
            configId,
        ),
    ).toBe(customHost);
});

test('config-server shows discovered hosts in the combobox', async ({
    editor,
}) => {
    let discoveryRequested = false;
    await editor.route('**/homeassistant/discover**', (route) => {
        discoveryRequested = true;
        return route.fulfill({
            json: [
                {
                    label: 'Test instance (http://test-home-assistant:8123)',
                    value: 'http://test-home-assistant:8123',
                },
            ],
        });
    });
    await openConfig(editor, configId);

    const host = editor.locator('ha-ws-combobox#node-config-input-host');
    const hostInput = host.locator('input');
    await hostInput.focus();
    await hostInput.press('Control+A');
    await hostInput.pressSequentially('Test');
    await expect.poll(() => discoveryRequested).toBe(true);
    const suggestion = host.getByRole('option', {
        name: 'Test instance (http://test-home-assistant:8123)',
    });
    await expect(suggestion).toBeVisible();
    await suggestion.click();

    await expect(host).toHaveJSProperty(
        'value',
        'http://test-home-assistant:8123',
    );
});

test('config-server shows the rows of the add-on, heartbeat and certificate settings', async ({
    editor,
}) => {
    await openConfig(editor, configId);
    const addon = editor.locator('#node-config-input-addon input');
    const serverInfo = editor.locator('#server-info');
    const delay = editor.locator('#node-config-input-connectionDelay');
    await expect(serverInfo).toBeVisible();
    await expect(delay).toBeHidden();
    await addon.check();
    await expect(serverInfo).toBeHidden();
    await expect(delay).toBeVisible();
    await addon.uncheck();
    await expect(serverInfo).toBeVisible();
    await expect(delay).toBeHidden();

    const heartbeat = editor.locator('#node-config-input-heartbeat input');
    const interval = editor.locator('#node-config-input-heartbeatInterval');
    await expect(interval).toBeHidden();
    await heartbeat.check();
    await expect(interval).toBeVisible();
    await heartbeat.uncheck();
    await expect(interval).toBeHidden();

    await editor.locator('#accept_unauthorized_certs input').check();
    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);
    expect(await exportNode(editor, configId)).toMatchObject({
        addon: false,
        rejectUnauthorizedCerts: false,
    });
    await openConfig(editor, configId);
    await expect(
        editor.locator('#accept_unauthorized_certs input'),
    ).toBeChecked();
});

test('config-server ticks the add-on box for an add-on base URL', async ({
    editor,
}) => {
    await editor.route('**/credentials/server/**', (route) =>
        route.fulfill({ json: { host: 'http://supervisor/core' } }),
    );
    await openConfig(editor, configId);

    await expect(
        editor.locator('#node-config-input-addon input'),
    ).toBeChecked();
    await expect(editor.locator('#server-info')).toBeHidden();
});

test('config-server shows time formats in the chosen hour cycle', async ({
    editor,
}) => {
    await openConfig(editor, configId);
    await editor.locator('#ui-settings summary').click();
    const options = editor.locator(
        '#node-config-input-statusTimeFormat option',
    );
    // as the tray opens, then for each choice
    await expect(options).toHaveText([/3:04/, /3:04:05/, /3:04:05[.,]006/]);

    const pick = (name: string) =>
        pickOption(editor, '#node-config-input-statusHourCycle', name);
    await pick('12-hour format');
    await expect(options).toHaveText([/AM/, /AM/, /AM/]);
    await pick('24-hour format');
    await expect(options).toHaveText([
        /^03:04$/,
        /^03:04:05$/,
        /^03:04:05[.,]006$/,
    ]);
});

test('config-server asks for hosts once, and again after a failure', async ({
    editor,
}) => {
    const requests: string[] = [];
    await editor.route('**/homeassistant/discover**', (route) => {
        requests.push(route.request().url());
        return requests.length === 1
            ? route.fulfill({ status: 500 })
            : route.fulfill({
                  json: [{ label: 'Found', value: 'http://found:8123' }],
              });
    });
    await openConfig(editor, configId);
    const host = editor.locator('ha-ws-combobox#node-config-input-host');
    const input = host.locator('input');

    const type = async (text: string) => {
        await input.focus();
        await input.press('Control+A');
        await input.pressSequentially(text);
    };

    await type('f');
    await expect.poll(() => requests.length).toBe(1);
    // the failure has reached the list before the next try
    await expect(host.locator('.failed')).toBeVisible();
    await expect(host.getByRole('status')).toHaveText('Search failed');
    await type('fo');
    await expect(host.getByRole('option', { name: 'Found' })).toBeVisible();
    await type('fou');
    await expect(host.getByRole('option', { name: 'Found' })).toBeVisible();

    expect(requests).toHaveLength(2);
    // past the browser's cache
    expect(new URL(requests[1]).pathname).toBe('/homeassistant/discover');
    expect(new URL(requests[1]).searchParams.get('_')).toMatch(/^\d+$/);
});

test('config-server saves what is typed and picked in its rows', async ({
    editor,
}) => {
    await openConfig(editor, configId);
    await editor.locator('#node-config-input-name input').fill('Cabin');
    await editor.locator('#node-config-input-heartbeat input').check();
    const interval = editor.locator('#node-config-input-heartbeatInterval');
    await interval.locator('input').fill('5');
    await interval.locator('input').blur();
    await expect(interval).toHaveClass(/input-error/);
    await interval.locator('input').fill('20');
    await interval.locator('input').blur();
    await expect(interval).not.toHaveClass(/input-error/);
    await editor.locator('#ui-settings summary').click();
    await editor.locator('#node-config-input-cacheJson input').uncheck();
    await pickOption(editor, '#node-config-input-areaSelector', 'id');
    await pickOption(editor, '#node-config-input-statusMonth', 'long');
    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);

    expect(await exportNode(editor, configId)).toMatchObject({
        name: 'Cabin',
        heartbeat: true,
        heartbeatInterval: '20',
        cacheJson: false,
        areaSelector: 'id',
        statusMonth: 'long',
    });
});

const notices = (editor: Page) => editor.locator('.red-ui-notification');

async function saveWithHost(editor: Page, host: string) {
    await openConfig(editor, configId);
    const input = editor.locator('ha-ws-combobox#node-config-input-host input');
    await input.fill(host);
    await input.press('Tab');
    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);
}

const savedHost = (editor: Page) =>
    editor.evaluate((id) => RED.nodes.node(id).credentials.host, configId);

test('config-server tidies the base URL on save', async ({ editor }) => {
    await saveWithHost(editor, '  http://ha.local:8123//  ');

    expect(await savedHost(editor)).toBe('http://ha.local:8123');
    await expect(notices(editor).filter({ hasText: 'Base URL' })).toHaveCount(
        0,
    );
    expect(await exportNode(editor, configId)).toMatchObject({
        addon: false,
        rejectUnauthorizedCerts: true,
        connectionDelay: false,
    });
});

test('config-server warns, in text, about a base URL with a path', async ({
    editor,
}) => {
    await saveWithHost(editor, 'http://ha.local:8123/<b>x</b>');

    await expect(
        notices(editor).filter({
            hasText:
                'Invalid format of Base URL: http://ha.local:8123/<b>x</b>',
        }),
    ).toBeVisible();
});

test('config-server takes an environment variable as base URL', async ({
    editor,
}) => {
    // eslint-disable-next-line no-template-curly-in-string
    const host = '${HA_URL}';
    await saveWithHost(editor, host);

    expect(await savedHost(editor)).toBe(host);
    await expect(notices(editor).filter({ hasText: 'Base URL' })).toHaveCount(
        0,
    );
});

test('config-server saves the add-on with certificates checked', async ({
    editor,
}) => {
    await openConfig(editor, configId);
    await editor.locator('#accept_unauthorized_certs input').check();
    await editor.locator('#node-config-input-addon input').check();
    await editor.locator('#node-config-input-connectionDelay input').check();
    await editor.locator('#node-config-dialog-ok').click();
    await expect(editor.locator('#node-config-dialog-ok')).toHaveCount(0);

    expect(await exportNode(editor, configId)).toMatchObject({
        addon: true,
        rejectUnauthorizedCerts: true,
        connectionDelay: true,
    });
});

test('config-server dialog has no margin of its own', async ({ editor }) => {
    await openConfig(editor, configId);

    await expect(editor.locator('#node-config-dialog-edit-form')).toHaveCSS(
        'margin',
        '0px',
    );
});
