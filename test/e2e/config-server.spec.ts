import { expect } from '@playwright/test';

import {
    expectConfigRoundTrip,
    exportNode,
    openConfig,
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
