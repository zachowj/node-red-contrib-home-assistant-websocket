import { expect, type Page } from '@playwright/test';

import {
    box,
    done,
    exportNode,
    loadEditor,
    openNode,
    pickOption,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

test('device picker follows the selected server', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'device-default');
    const picker = editor.getByRole('combobox', {
        name: 'Device',
        exact: true,
    });

    await expect(picker).toContainText('Thermometer');
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');
    await expect(picker).toContainText('device-thermometer');
    await expect(editor.locator('#noDataAlert')).toContainText(
        'No data from Home Assistant yet',
    );
});

test('the picker and plain controls align when the tray is wide', async ({
    editor,
}) => {
    await openNode(editor, 'device-default');
    await editor
        .locator('#dialog-form')
        .evaluate((form) => (form.style.width = '900px'));
    const name = await box(editor, '#node-input-name input');
    const outputs = await box(editor, '#node-input-outputProperties');
    for (const selector of [
        '#ha-device .input-row',
        '.form-row:has(#node-input-server) > div',
        '#node-input-deviceType button',
        '#event button',
    ]) {
        const control = await box(editor, selector);
        expect(Math.abs(control.x - name.x), selector).toBeLessThanOrEqual(1);
        expect(
            Math.abs(control.x + control.width - outputs.x - outputs.width),
            selector,
        ).toBeLessThanOrEqual(1);
    }
});

const triggerRows = [
    {
        property: 'payload',
        propertyType: 'msg',
        value: '',
        valueType: 'eventData',
    },
    {
        property: 'topic',
        propertyType: 'msg',
        value: '',
        valueType: 'triggerId',
    },
];

test('switching trigger and action swaps the offered types and default rows', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'device-default');
    const outputs = editor.locator('#node-input-outputProperties');
    const types = () =>
        outputs.evaluate((el: any) =>
            el.valueTypes.map((type: any) =>
                typeof type === 'string' ? type : type.value,
            ),
        );
    const rows = () => outputs.evaluate((el: any) => el.value);
    expect(await types()).toContain('eventData');
    expect(await types()).toContain('triggerId');
    await pickOption(editor, '#node-input-deviceType', 'Action');
    await expect.poll(types).toContain('data');
    expect(await types()).not.toContain('eventData');
    expect(await rows()).toEqual([]);
    await pickOption(editor, '#node-input-deviceType', 'Trigger');
    await expect.poll(types).toContain('eventData');
    expect(await rows()).toEqual(triggerRows);
    await pickOption(editor, '#node-input-deviceType', 'Action');
    await done(editor);
    expect(
        (await exportNode(editor, 'device-default')).outputProperties,
    ).toEqual([]);
});

test('switching to action keeps rows that are not the defaults', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'device-types');
    const { outputProperties } = await exportNode(editor, 'device-types');
    await pickOption(editor, '#node-input-deviceType', 'Action');
    await done(editor);
    expect(await exportNode(editor, 'device-types')).toMatchObject({
        deviceType: 'action',
        outputProperties,
    });
});

test('an action node opens with an action row and no "Expose as"', async ({
    editor,
}) => {
    await openNode(editor, 'device-action');
    await expect(editor.locator('#event label')).toHaveText('Action');
    await expect(editor.locator('#exposed-as-row')).toBeHidden();
});

test('the event row is translated after a type change', async ({ editor }) => {
    // Another language's words, so a raw `action` can't pass for a translation
    await editor.route('**/nodes/messages*', async (route) => {
        const response = await route.fetch();
        const catalogs = await response.json();
        for (const catalog of Object.values<any>(catalogs)) {
            const label = catalog['ha-device']?.label;
            if (!label) continue;
            Object.assign(label, {
                action: 'Aktion',
                no_actions: 'Keine Aktionen',
                no_triggers: 'Keine Ausl\u00f6ser',
                trigger: 'Ausl\u00f6ser',
            });
            // the form's own strings, where the package holds them
            const form = catalog['editor-components']?.deviceForm;
            if (form) {
                Object.assign(form, {
                    noActions: 'Keine Aktionen',
                    noTriggers: 'Keine Ausl\u00f6ser',
                });
            }
        }
        await route.fulfill({ response, json: catalogs });
    });
    for (const list of ['deviceActions', 'deviceTriggers']) {
        await editor.route(`**/homeassistant/${list}/**`, (route) =>
            route.fulfill({ json: { success: true, data: [] } }),
        );
    }
    await loadEditor(editor);
    await receiveData(editor);
    await openNode(editor, 'device-default');
    const label = editor.locator('#event label');
    const option = editor.locator('#event button');
    await expect(label).toHaveText('Ausl\u00f6ser');
    await expect(option).toContainText('Keine Ausl\u00f6ser');
    await pickOption(editor, '#node-input-deviceType', 'Aktion');
    await expect(label).toHaveText('Aktion');
    await expect(option).toContainText('Keine Aktionen');
});

test('selecting a device loads and saves its trigger and capability', async ({
    editor,
}) => {
    const trigger = {
        device_id: 'device-thermometer',
        domain: 'sensor',
        platform: 'device',
        type: 'temperature',
    };
    await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
        route.fulfill({ json: { success: true, data: [trigger] } }),
    );
    await editor.route(
        '**/homeassistant/deviceTriggerCapabilities/**',
        (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: [{ name: 'threshold', type: 'float' }],
                },
            }),
    );
    await seedCommsStores(editor);
    await openNode(editor, 'device-empty');
    await expect(editor.locator('#event')).toBeHidden();
    await editor.getByRole('combobox', { name: 'Device', exact: true }).click();
    await editor
        .locator('#ha-device [role="option"]')
        .filter({ hasText: 'Thermometer' })
        .click();
    await expect(editor.locator('#event button')).toBeEnabled();
    await editor
        .getByRole('textbox', { name: 'Threshold', exact: true })
        .fill('12');
    await done(editor);
    expect(await exportNode(editor, 'device-empty')).toMatchObject({
        device: 'device-thermometer',
        event: trigger,
        capabilities: [{ name: 'threshold', type: 'float', value: 12 }],
    });
});

test('an integer box takes a number past its minimum, key by key', async ({
    editor,
}) => {
    await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: [
                    {
                        device_id: 'device-thermometer',
                        domain: 'sensor',
                        platform: 'device',
                        type: 'temperature',
                    },
                ],
            },
        }),
    );
    await editor.route(
        '**/homeassistant/deviceTriggerCapabilities/**',
        (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: [
                        {
                            name: 'level',
                            type: 'integer',
                            optional: false,
                            valueMin: 10,
                            valueMax: 100,
                        },
                    ],
                },
            }),
    );
    await seedCommsStores(editor);
    await openNode(editor, 'device-empty');
    await editor.getByRole('combobox', { name: 'Device', exact: true }).click();
    await editor
        .locator('#ha-device [role="option"]')
        .filter({ hasText: 'Thermometer' })
        .click();
    const amount = editor.locator(
        '#ha-device-fields [data-field="level"] input.amount',
    );
    await amount.fill('');
    await amount.pressSequentially('5');
    await amount.press('Tab');
    await expect(amount).toHaveValue('10');
    await amount.fill('');
    await amount.pressSequentially('15');
    await expect(amount).toHaveValue('15');
    await done(editor);
    expect(await exportNode(editor, 'device-empty')).toMatchObject({
        capabilities: [{ name: 'level', type: 'integer', value: 15 }],
    });
});

test('the event row and its extra fields widen with the tray', async ({
    editor,
}) => {
    const trigger = {
        device_id: 'device-thermometer',
        domain: 'sensor',
        platform: 'device',
        type: 'temperature',
    };
    await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
        route.fulfill({ json: { success: true, data: [trigger] } }),
    );
    await editor.route(
        '**/homeassistant/deviceTriggerCapabilities/**',
        (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: [
                        {
                            name: 'above',
                            type: 'float',
                            description: { suffix: 'deg' },
                        },
                        { name: 'flag', type: 'boolean' },
                        { name: 'for', type: 'positive_time_period_dict' },
                        { name: 'level', type: 'integer', valueMax: 10 },
                        { name: 'mode', type: 'select', options: [['a', 'A']] },
                        { name: 'note', type: 'string' },
                    ],
                },
            }),
    );
    await editor.route('**/homeassistant/icons/**', (route) =>
        route.fulfill({ json: { sensor: { _: { default: 'M0 0h24v24z' } } } }),
    );
    await openNode(editor, 'device-default');
    await editor
        .locator('#dialog-form')
        .evaluate((form) => (form.style.width = '900px'));
    const fields = '#ha-device-fields';
    const field = (name: string) => `${fields} [data-field="${name}"]`;
    await expect(editor.locator(field('note'))).toBeVisible();
    await expect(editor.locator('#event button .nrwc-icon')).toBeVisible();

    const name = await box(editor, '#node-input-name input');
    const end = name.x + name.width;
    const rightEdge = async (selector: string) => {
        const control = await box(editor, selector);
        return control.x + control.width;
    };
    for (const selector of [
        '#event button',
        // the unit is inside this input
        `${field('above')} input`,
        `${field('for')} ha-ws-select`,
        `${field('level')} input.amount`,
        `${field('mode')} ha-ws-select`,
        `${field('note')} input`,
    ]) {
        expect(
            Math.abs((await rightEdge(selector)) - end),
            selector,
        ).toBeLessThanOrEqual(1);
    }
    for (const selector of [
        '#event button',
        `${field('above')} input`,
        `${field('for')} input`,
        `${field('level')} input[type="checkbox"]`,
        `${field('mode')} ha-ws-select`,
        `${field('note')} input`,
    ]) {
        const control = await box(editor, selector);
        expect(Math.abs(control.x - name.x), selector).toBeLessThanOrEqual(1);
    }
    // what sits beside a control takes only its own room
    for (const selector of [
        `${field('flag')} input`,
        `${field('above')} .suffix`,
    ]) {
        expect((await box(editor, selector)).width, selector).toBeLessThan(40);
    }
});

test('each event in the list has its domain icon', async ({ editor }) => {
    await receiveData(editor);
    await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: [
                    temperature,
                    // a domain that has no icon
                    { ...temperature, domain: 'zha', type: 'remote_press' },
                ],
            },
        }),
    );
    await editor.route('**/homeassistant/icons/**', (route) =>
        route.fulfill({ json: { sensor: { _: { default: 'M0 0h24v24z' } } } }),
    );
    await openNode(editor, 'device-default');
    const button = editor.locator('#event button');
    await expect(button).toBeEnabled();
    // the selected event keeps its name beside its icon
    await expect(button.locator('path[d="M0 0h24v24z"]')).toBeVisible();
    await expect(button.locator('.text')).toHaveText('temperature');
    await expect(button.locator('.text')).toBeVisible();
    await expect(editor.locator('#ha-device-event-icon')).toHaveCount(0);

    await button.click();
    const options = editor.locator('#event [role="option"]');
    await expect(options).toHaveText(['temperature', 'remote_press']);
    await expect(options.nth(0).locator('path[d="M0 0h24v24z"]')).toBeVisible();
    await expect(options.nth(1).locator('svg')).toHaveCount(0);
    const textStarts = await options.evaluateAll((rows) =>
        rows.map((row) => {
            const range = document.createRange();
            range.selectNode(
                [...row.childNodes].find(
                    (node) =>
                        node.nodeType === Node.TEXT_NODE &&
                        node.textContent?.trim(),
                )!,
            );
            return range.getBoundingClientRect().left;
        }),
    );
    expect(textStarts[1]).toBe(textStarts[0]);
});

test('a failed trigger list says triggers', async ({ editor }) => {
    await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
        route.fulfill({ json: { success: false, message: 'e2e failure' } }),
    );
    await seedCommsStores(editor);
    await openNode(editor, 'device-default');
    await expect(
        editor
            .locator('.red-ui-notification')
            .filter({ hasText: 'e2e failure' }),
    ).toContainText('Failed to fetch triggers.');
});

const spinner = '#ha-device-event-spinner';

/** Answers the requests to a list only once `release` is called. */
async function holdRoute(editor: Page, list: string, json: unknown) {
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    await editor.route(`**/homeassistant/${list}/**`, async (route) => {
        await released;
        await route.fulfill({ json });
    });
    return release;
}

const temperature = {
    device_id: 'device-thermometer',
    domain: 'sensor',
    platform: 'device',
    type: 'temperature',
};

test('a slow load shows a spinner until the capabilities arrive', async ({
    editor,
}) => {
    const releaseEvents = await holdRoute(editor, 'deviceTriggers', {
        success: true,
        data: [temperature],
    });
    const releaseCapabilities = await holdRoute(
        editor,
        'deviceTriggerCapabilities',
        { success: true, data: [{ name: 'threshold', type: 'float' }] },
    );
    await seedCommsStores(editor);
    await openNode(editor, 'device-default');
    await expect(editor.locator(spinner)).toBeVisible();

    releaseEvents();
    await expect(editor.locator('#event button')).toBeEnabled();
    await expect(editor.locator(spinner)).toBeVisible();

    releaseCapabilities();
    await expect(
        editor.locator('#ha-device-fields [data-field="threshold"]'),
    ).toBeVisible();
    await expect(editor.locator(spinner)).toBeHidden();
});

for (const list of ['deviceTriggers', 'deviceTriggerCapabilities']) {
    test(`the spinner goes when ${list} fails`, async ({ editor }) => {
        await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
            route.fulfill({ json: { success: true, data: [temperature] } }),
        );
        const release = await holdRoute(editor, list, {
            success: false,
            message: 'e2e failure',
        });
        await seedCommsStores(editor);
        await openNode(editor, 'device-default');
        await expect(editor.locator(spinner)).toBeVisible();

        release();
        await expect(
            editor
                .locator('.red-ui-notification')
                .filter({ hasText: 'e2e failure' }),
        ).toBeVisible();
        await expect(editor.locator(spinner)).toBeHidden();
    });
}

test('a newer load replaces the spinner of the one before', async ({
    editor,
}) => {
    await holdRoute(editor, 'deviceTriggers', { success: true, data: [] });
    await editor.route('**/homeassistant/deviceActions/**', (route) =>
        route.fulfill({ json: { success: true, data: [] } }),
    );
    await seedCommsStores(editor);
    await openNode(editor, 'device-default');
    await expect(editor.locator(spinner)).toBeVisible();

    // the trigger list is still loading
    await pickOption(editor, '#node-input-deviceType', 'Action');
    await expect(editor.locator(spinner)).toBeHidden();
});

test('a load under 200 ms shows no spinner', async ({ editor }) => {
    await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
        route.fulfill({ json: { success: true, data: [temperature] } }),
    );
    await editor.route(
        '**/homeassistant/deviceTriggerCapabilities/**',
        (route) => route.fulfill({ json: { success: true, data: [] } }),
    );
    await seedCommsStores(editor);
    await editor.clock.install();
    await openNode(editor, 'device-default');
    await expect(editor.locator('#event button')).toBeEnabled();

    // a new load, with the page's timers stopped
    const release = await holdRoute(editor, 'deviceTriggerCapabilities', {
        success: true,
        data: [],
    });
    await editor.clock.pauseAt(Date.now() + 60_000);
    await editor.locator('#event').dispatchEvent('change');
    await editor.clock.runFor(199);
    await expect(editor.locator(spinner)).toBeHidden();
    await editor.clock.runFor(1);
    await expect(editor.locator(spinner)).toBeVisible();
    release();
});

test('an action field takes a source and keeps it across reopen', async ({
    editor,
}) => {
    const action = {
        device_id: 'device-thermometer',
        domain: 'number',
        type: 'set_value',
    };
    await editor.route('**/homeassistant/deviceActions/**', (route) =>
        route.fulfill({ json: { success: true, data: [action] } }),
    );
    await editor.route(
        '**/homeassistant/deviceActionCapabilities/**',
        (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: [
                        { name: 'level', type: 'float' },
                        { name: 'count', type: 'integer', optional: false },
                        { name: 'note', type: 'string' },
                        { name: 'flag', type: 'boolean' },
                        { name: 'mode', selector: { select: { options: [] } } },
                        { name: 'hold', selector: { duration: {} } },
                    ],
                },
            }),
    );
    // without the server's data the form is locked
    await seedCommsStores(editor);
    await openNode(editor, 'device-action-typed');
    const fields = editor.locator('#ha-device-fields');
    const field = (name: string) => fields.locator(`[data-field="${name}"]`);
    await expect(field('level').locator('input')).toHaveValue('payload.level');
    const stored = await exportNode(editor, 'device-action-typed');
    await done(editor);
    expect(await exportNode(editor, 'device-action-typed')).toEqual(stored);

    await openNode(editor, 'device-action-typed');
    await pickOption(
        editor,
        '#ha-device-fields [data-field="count"] ha-ws-select.source',
        'flow.',
    );
    // the typed input of the new source has the focus
    await expect(field('count').locator('ha-ws-typed-input')).toBeFocused();
    await field('count').locator('input').fill('counter');
    await pickOption(
        editor,
        '#ha-device-fields [data-field="flag"] ha-ws-select.source',
        'msg.',
    );
    await field('flag').locator('input').fill('flag');
    await done(editor);
    expect(
        (await exportNode(editor, 'device-action-typed')).capabilities,
    ).toContainEqual({
        name: 'count',
        type: 'integer',
        value: 'counter',
        valueType: 'flow',
    });
    expect(
        (await exportNode(editor, 'device-action-typed')).capabilities,
    ).toContainEqual({
        name: 'flag',
        type: 'boolean',
        value: 'flag',
        valueType: 'msg',
    });

    await openNode(editor, 'device-action-typed');
    await expect(field('count').locator('input')).toHaveValue('counter');
});

const press = (type: string) => ({ ...temperature, type });

/** Trigger lists by server, and one threshold field for every trigger. */
async function routeTriggers(editor: Page) {
    await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
        route.fulfill({
            json: {
                success: true,
                data: route.request().url().includes('e2e-server-other')
                    ? [press('other_server_press')]
                    : [temperature, press('humidity')],
            },
        }),
    );
    await editor.route(
        '**/homeassistant/deviceTriggerCapabilities/**',
        (route) =>
            route.fulfill({
                json: {
                    success: true,
                    data: [{ name: 'above', type: 'float' }],
                },
            }),
    );
}

const above = '#ha-device-fields [data-field="above"] input';

test('another server reloads the events and their fields', async ({
    editor,
}) => {
    await routeTriggers(editor);
    await seedCommsStores(editor);
    await openNode(editor, 'device-event');
    await expect(editor.locator(above)).toHaveValue('21.5');
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');
    await expect(editor.locator('#event button')).toContainText(
        'other_server_press',
    );
    // the stored values belong to the event of the other server
    await expect(editor.locator(above)).toHaveValue('');
});

test('a picked event and an edited field are saved', async ({ editor }) => {
    await routeTriggers(editor);
    await seedCommsStores(editor);
    await openNode(editor, 'device-event');
    await expect(editor.locator(above)).toHaveValue('21.5');
    await pickOption(editor, '#event', 'humidity');
    await expect(editor.locator(above)).toHaveValue('');
    await editor.locator(above).fill('7');
    await done(editor);
    expect(await exportNode(editor, 'device-event')).toMatchObject({
        device: 'device-thermometer',
        event: press('humidity'),
        capabilities: [{ name: 'above', type: 'float', value: 7 }],
        inputs: 0,
    });
});

test('a cleared device is saved', async ({ editor }) => {
    await editor.route('**/homeassistant/deviceTriggers/**', (route) =>
        route.fulfill({ json: { success: true, data: [temperature] } }),
    );
    await editor.route(
        '**/homeassistant/deviceTriggerCapabilities/**',
        (route) => route.fulfill({ json: { success: true, data: [] } }),
    );
    await seedCommsStores(editor);
    await openNode(editor, 'device-default');
    await expect(editor.locator('#event button')).toBeEnabled();

    await editor
        .getByRole('combobox', { name: 'Device', exact: true })
        .press('Delete');
    await expect(editor.locator('#event')).toBeHidden();
    await done(editor);

    const node = await exportNode(editor, 'device-default');
    expect(node.device).toBe('');
    expect(node.event).toBeUndefined();
});

test('Done before the events arrive keeps what is stored', async ({
    editor,
}) => {
    await holdRoute(editor, 'deviceTriggers', { success: true, data: [] });
    await seedCommsStores(editor);
    await openNode(editor, 'device-event');
    const stored = await exportNode(editor, 'device-event');
    await done(editor);
    expect(await exportNode(editor, 'device-event')).toEqual(stored);
});

test('the type sets the input count and the "Expose as" row', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'device-default');
    const exposeAs = editor.locator('#exposed-as-row');
    await expect(exposeAs).toBeVisible();
    await pickOption(editor, '#node-input-deviceType', 'Action');
    await expect(exposeAs).toBeHidden();
    await done(editor);
    expect(await exportNode(editor, 'device-default')).toMatchObject({
        deviceType: 'action',
        inputs: 1,
    });
});
