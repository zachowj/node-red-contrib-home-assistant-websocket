import { expect, Page } from '@playwright/test';

import type { NRTypedInput } from '../../packages/editor-components/src/components/NRTypedInput/NRTypedInput';
import {
    done,
    expectAligned,
    expectFullWidth,
    expectRoundTrip,
    expectTrayClosed,
    exportNode,
    libDialog,
    openNode,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

/** Pushes the actions the seeded server offers. */
const publishServices = (editor: Page, services: object) =>
    editor.evaluate((services) => {
        (window as any).e2eComms.socket.dispatchEvent(
            new MessageEvent('message', {
                data: JSON.stringify([
                    {
                        topic: 'homeassistant/services/e2e-server',
                        data: services,
                    },
                ]),
            }),
        );
    }, services);

async function cancel(editor: Page) {
    // Node-RED's own pop-ups cover the tray's buttons
    await editor.addStyleTag({
        content: '#red-ui-notifications { display: none !important; }',
    });
    await editor.locator('#node-dialog-cancel').click();
    await expectTrayClosed(editor);
}

/** The dialog that takes a pasted action step. */
const importDialog = (editor: Page) =>
    libDialog(editor, 'Import from Home Assistant');

async function openAdvanced(editor: Page) {
    await editor.locator('#action-advanced > summary').click();
}

test('action filters target choices and saves edits', async ({ editor }) => {
    await seedCommsStores(editor);
    await publishServices(editor, {
        sensor: {
            update: { fields: {}, target: { entity: { domain: 'sensor' } } },
        },
    });
    await openNode(editor, 'action-default');
    const action = editor.locator('#ha-action');
    await action.locator('.field').click();
    await action.getByRole('option', { name: /sensor.update/ }).click();
    const targets = editor.locator('#target-list');
    await targets.getByRole('button', { name: /add target/i }).click();
    await targets.getByRole('menuitem', { name: 'Entity' }).click();
    const entity = targets.locator('ha-ws-entity-selector');
    await entity.locator('.field').click();
    await expect(
        entity.getByRole('option', { name: /Kitchen temperature/ }),
    ).toBeVisible();
    await expect(
        entity.getByRole('option', { name: /Front door/ }),
    ).toHaveCount(0);
    await entity.getByRole('option', { name: /Kitchen temperature/ }).click();
    await openAdvanced(editor);
    await editor.locator('#node-input-data input').fill('{"test": true}');
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        action: 'sensor.update',
        entityId: ['sensor.kitchen_temperature'],
        data: '{"test": true}',
    });
});

test('action: typing on the new target picker starts the search', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, {
        sensor: {
            update: { fields: {}, target: { entity: { domain: 'sensor' } } },
        },
    });
    await openNode(editor, 'action-default');
    const action = editor.locator('#ha-action');
    await action.locator('.field').click();
    await action.getByRole('option', { name: /sensor.update/ }).click();
    const targets = editor.locator('#target-list');
    await targets.getByRole('button', { name: /add target/i }).click();
    await targets.getByRole('menuitem', { name: 'Entity' }).click();
    const entity = targets.locator('ha-ws-entity-selector');
    await expect(entity.locator('.field')).toBeFocused();
    await editor.keyboard.type('kit');
    await expect(entity.locator('.search input')).toBeFocused();
    await expect(entity.locator('.search input')).toHaveValue('kit');
});

test('action: accepts blank JSON data', async ({ editor }) => {
    await openNode(editor, 'action-default');
    const valid = await editor.locator('#node-input-data').evaluate((el) => {
        const data = el as HTMLElement & NRTypedInput;
        data.type = 'json';
        data.value = '';
        return data.validate();
    });
    expect(valid).toBe(true);
});

test('action controls align with the name row', async ({ editor }) => {
    await openNode(editor, 'action-default');
    await expectAligned(editor, ['#ha-action .field']);
});

test('action data override sits folded under Advanced', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'action-default');
    const advanced = editor.locator('#action-advanced');
    await expect(advanced).not.toHaveAttribute('open', '');
    await expect(editor.locator('#node-input-data')).toBeHidden();
    await openAdvanced(editor);
    await expect(advanced).toHaveAttribute('open', '');
    await expect(editor.locator('#node-input-data')).toBeVisible();
});

test('action plain rows widen with the lib rows', async ({ editor }) => {
    await expectFullWidth(editor, 'action-default', 'ha-ws-output-properties', [
        '#node-input-name',
        '#node-input-queue',
    ]);
});

test('action selector follows the server row', async ({ editor }) => {
    await seedCommsStores(editor);
    // the other server has entities, so the form stays open, but no actions
    await receiveData(editor, 'e2e-server-other');
    await openNode(editor, 'action-default');
    const action = editor.locator('#ha-action');
    const option = action.getByRole('option', { name: /light.turn_on/ });
    await action.locator('.field').click();
    await expect(option).toBeVisible();
    await editor.keyboard.press('Escape');
    // the editor ignores the server it already had while the tray opens
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');
    await action.locator('.field').click();
    await expect(editor.locator('#noDataAlert')).toBeHidden();
    await expect(option).toHaveCount(0);
});

test('action without targets hides them and saves none', async ({ editor }) => {
    await seedCommsStores(editor);
    await publishServices(editor, {
        light: { turn_on: { fields: {}, target: {} } },
        homeassistant: { restart: { fields: {} } },
    });
    await openNode(editor, 'action-targets');
    const targets = editor.locator('#target-list');
    await expect(targets).toBeVisible();
    const action = editor.locator('#ha-action');
    await action.locator('.field').click();
    await action.getByRole('option', { name: /homeassistant.restart/ }).click();
    await expect(targets).toBeHidden();
    await done(editor);
    expect(await exportNode(editor, 'action-targets')).toMatchObject({
        action: 'homeassistant.restart',
        floorId: [],
        areaId: [],
        deviceId: [],
        entityId: [],
        labelId: [],
    });
});

test('action data follows its type', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'action-default');
    await openAdvanced(editor);
    const tags = editor.locator('#node-input-mustacheAltTags');
    await expect(tags).toBeHidden();
    const data = editor.locator('#node-input-data');
    await data.locator('.type-select button').click();
    await data.getByRole('option', { name: 'JSON', exact: true }).click();
    await expect(tags).toBeVisible();
    await data.locator('.type-select button').click();
    await data.getByRole('option', { name: 'expression' }).click();
    await expect(tags).toBeHidden();
});

test('action offers alternate tags once an import makes Data JSON', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-empty');
    await openAdvanced(editor);
    const tags = editor.locator('#node-input-mustacheAltTags');
    await expect(tags).toBeHidden();
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await dialog.getByRole('textbox').fill(STEP);
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(tags).toBeVisible();
});

test('action shows the fields of its action and saves the ones included', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, {
        light: {
            turn_on: {
                fields: {
                    brightness: {
                        name: 'Brightness',
                        selector: { number: { min: 0, max: 255 } },
                    },
                    transition: {
                        required: true,
                        selector: { number: {} },
                    },
                },
                target: {},
            },
        },
    });
    await openNode(editor, 'action-default');
    const form = editor.locator('#action-fields');
    await expect(form.locator('label[for=include-brightness]')).toHaveText(
        'Brightness',
    );
    await expect(form.locator('#include-transition')).toHaveCount(0);
    await form.locator('#include-brightness').check();
    await form.locator('ha-ws-number-field input').first().fill('120');
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        actionFields: { brightness: { type: 'value', value: 120 } },
    });
});

test('action warns of a stored value its field cannot show and keeps it', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'action-unshowable');
    await expect(editor.locator('#action-fields .problem.value')).toHaveText([
        /Sends "Alex,Sam" as text, not as a list/,
        /Sends "00:05:00", which this field can't show/,
        /Sends "on", which this field can't show/,
    ]);
    await cancel(editor);
    // Done changes neither the node nor the flow
    await expectRoundTrip(editor, 'action-unshowable', 'api-call-service');
    expect(
        await editor.evaluate(
            () => (window as any).RED.nodes.node('action-unshowable').valid,
        ),
    ).toBe(true);
});

test('action shows what the picked action does', async ({ editor }) => {
    await seedCommsStores(editor);
    await publishServices(editor, {
        light: {
            turn_on: {
                description: 'Turn on one or more lights.',
                fields: {},
                target: {},
            },
        },
    });
    await openNode(editor, 'action-default');
    await expect(editor.locator('#ha-action-info')).toBeVisible();
    await expect(editor.locator('#ha-action-description')).toHaveText(
        'Turn on one or more lights.',
    );
    // no manifest from the test server: no "?" link
    await expect(editor.locator('#ha-action-docs')).toBeHidden();
});

test('action links the integration documentation', async ({ editor }) => {
    await editor.route('**/homeassistant/manifest/**', (route) =>
        route.fulfill({
            json: { url: 'https://www.home-assistant.io/integrations/light' },
        }),
    );
    await seedCommsStores(editor);
    await publishServices(editor, { light: { turn_on: { fields: {} } } });
    await openNode(editor, 'action-default');
    const docs = editor.locator('#ha-action-docs');
    await expect(docs).toBeVisible();
    await expect(docs).toHaveAttribute(
        'href',
        'https://www.home-assistant.io/integrations/light',
    );
    await expect(editor.locator('#ha-action-info')).toBeVisible();
});

test('action drops a documentation link that arrives after the pick changed', async ({
    editor,
}) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let requested = false;
    await editor.route('**/homeassistant/manifest/**', async (route) => {
        requested = true;
        await gate;
        await route.fulfill({ json: { url: 'https://example.com/light' } });
    });
    await seedCommsStores(editor);
    await publishServices(editor, { light: { turn_on: { fields: {} } } });
    await openNode(editor, 'action-default');
    await expect.poll(() => requested).toBe(true);
    // the action goes away while the request is pending
    await publishServices(editor, { switch: { toggle: { fields: {} } } });
    release();
    await editor.waitForTimeout(300);
    await expect(editor.locator('#ha-action-docs')).toBeHidden();
    await expect(editor.locator('#ha-action-info')).toBeHidden();
});

test('action hides the info line when the action has no description', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, { light: { turn_on: { fields: {} } } });
    await openNode(editor, 'action-default');
    await expect(editor.locator('#ha-action-info')).toBeHidden();
});

test('action filters the targets once Home Assistant data arrives', async ({
    editor,
}) => {
    await openNode(editor, 'action-default');
    await seedCommsStores(editor);
    await publishServices(editor, {
        light: {
            turn_on: { fields: {}, target: { entity: { domain: 'sensor' } } },
        },
    });
    const targets = editor.locator('#target-list');
    await targets.getByRole('button', { name: /add target/i }).click();
    await targets.getByRole('menuitem', { name: 'Entity' }).click();
    const entity = targets.locator('ha-ws-entity-selector');
    await expect(entity.locator('.field')).toBeFocused();
    await entity.locator('.field').click();
    await expect(
        entity.getByRole('option', { name: /Kitchen temperature/ }),
    ).toBeVisible();
    await expect(
        entity.getByRole('option', { name: /Front door/ }),
    ).toHaveCount(0);
});

test('action without target support shows the targets it still holds', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, { light: { turn_on: { fields: {} } } });
    await openNode(editor, 'action-targets');
    const targets = editor.locator('#target-list');
    await expect(targets).toBeVisible();
    // the first row is the first stored floor
    await targets.getByRole('button', { name: 'Remove' }).first().click();
    await done(editor);
    expect(await exportNode(editor, 'action-targets')).toMatchObject({
        floorId: ['missing'],
        areaId: ['kitchen'],
        entityId: ['sensor.kitchen_temperature', 'light.missing'],
    });
});

test('action without target support hides an empty target list', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, { light: { turn_on: { fields: {} } } });
    await openNode(editor, 'action-default');
    await expect(editor.locator('#target-list')).toBeHidden();
});

test('action without target support keeps the row of its last removed target', async ({
    editor,
}) => {
    const services = { light: { turn_on: { fields: {} } } };
    await seedCommsStores(editor);
    await publishServices(editor, services);
    await openNode(editor, 'action-dynamic-target');
    const targets = editor.locator('#target-list');
    const remove = targets.getByRole('button', { name: 'Remove' });
    await expect(remove).toHaveCount(2);
    await remove.first().click();
    await remove.first().click();
    await expect(remove).toHaveCount(0);
    await expect(targets).toBeVisible();
    await publishServices(editor, services);
    await expect(targets).toBeVisible();
    // the next pick takes the empty row away
    const action = editor.locator('#ha-action');
    await publishServices(editor, {
        ...services,
        homeassistant: { restart: { fields: {} } },
    });
    await action.locator('.field').click();
    await action.getByRole('option', { name: /homeassistant.restart/ }).click();
    await expect(targets).toBeHidden();
});

test('action keeps showing a target added before the action turned out to take none', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, { light: {} });
    await openNode(editor, 'action-default');
    const targets = editor.locator('#target-list');
    await targets.getByRole('button', { name: /add target/i }).click();
    await targets.getByRole('menuitem', { name: 'Entity' }).click();
    const entity = targets.locator('ha-ws-entity-selector');
    await entity.locator('.field').click();
    await entity.getByRole('option', { name: /Front door/ }).click();
    await publishServices(editor, {
        light: { turn_on: { fields: { effect: { selector: { text: {} } } } } },
    });
    await expect(editor.locator('#include-effect')).toBeVisible();
    await expect(targets).toBeVisible();
});

test('action can be cleared with the mouse', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'action-default');
    await editor
        .locator('#ha-action')
        .getByRole('button', { name: 'Clear' })
        .click();
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        action: '',
    });
});

const LIGHT_SERVICES = {
    light: {
        turn_on: {
            fields: {
                brightness_pct: { selector: { number: {} } },
            },
            target: {},
        },
    },
};
const STEP = `action: light.turn_on
entity_id: light.hall
target:
  area_id: kitchen
alias: Hall
data:
  brightness_pct: 80
  effect: "{{ x }}"
`;

test('action form is given nothing new by a push that changes nothing', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-targets');
    await expect(editor.locator('#include-brightness_pct')).toBeVisible();
    const handles = {
        form: await editor.locator('#action-fields').elementHandle(),
        targets: await editor.locator('#target-list').elementHandle(),
    };
    const unchanged = await editor.evaluate(
        async ({ services, ...found }) => {
            const form = found.form as any;
            const targets = found.targets as any;
            const given = () => [
                form.schema,
                form.dataKeys,
                form.entityIds,
                targets.allowedIds,
            ];
            const before = given();
            (window as any).e2eComms.socket.dispatchEvent(
                new MessageEvent('message', {
                    data: JSON.stringify([
                        {
                            topic: 'homeassistant/services/e2e-server',
                            data: services,
                        },
                        {
                            topic: 'homeassistant/entity/e2e-server',
                            data: [
                                {
                                    entity_id: 'sensor.kitchen_temperature',
                                    state: '99',
                                    attributes: {},
                                },
                            ],
                        },
                    ]),
                }),
            );
            await form.updateComplete;
            return given().map((value, i) => value === before[i]);
        },
        { services: LIGHT_SERVICES, ...handles },
    );
    expect(unchanged).toEqual([true, true, true, true]);
});

test('Escape closes the action import dialog and leaves the tray open', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'action-empty');
    const opener = editor.locator('#ha-action-import');
    await opener.click();
    const dialog = importDialog(editor);
    await expect(dialog.getByRole('textbox')).toBeFocused();
    await editor.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
    await expect(editor.locator('#node-dialog-ok')).toBeVisible();
});

test('Node-RED ignores keys in the action import dialog', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'action-empty');
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await expect(dialog.getByRole('textbox')).toBeFocused();
    // Presses the tray's Done outside the dialog
    await editor.keyboard.press('Control+Enter');
    await expect(dialog).toBeVisible();
    await expect(editor.locator('#node-dialog-ok')).toBeVisible();

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await editor.keyboard.press('Control+Enter');
    await expectTrayClosed(editor);
});

test('action imports a pasted step into an empty node', async ({ editor }) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-empty');
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await dialog.getByRole('textbox').fill('- action: a.b\n- action: c.d');
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('exactly one');
    await dialog.getByRole('textbox').fill(STEP);
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    // nothing to replace, so no question; the summary shows where keys went
    await expect(dialog).toContainText('Not imported');
    await expect(dialog).toContainText('alias');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
    await done(editor);
    expect(await exportNode(editor, 'action-empty')).toMatchObject({
        action: 'light.turn_on',
        entityId: ['light.hall'],
        areaId: ['kitchen'],
        actionFields: { brightness_pct: { type: 'value', value: 80 } },
        data: '{\n  "effect": "{{ x }}"\n}',
        dataType: 'json',
    });
});

test('action asks before an import replaces what is set', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-default');
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await dialog.getByRole('textbox').fill(STEP);
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Replace');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        entityId: [],
        actionFields: {},
    });
});

test('action replaces its values once the import is confirmed', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-default');
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await dialog.getByRole('textbox').fill(STEP);
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await dialog.getByRole('button', { name: 'Replace', exact: true }).click();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        entityId: ['light.hall'],
        actionFields: { brightness_pct: { type: 'value', value: 80 } },
    });
});

test('action keeps JSONata data on import and lists what it left out', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-jsonata');
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await dialog.getByRole('textbox').fill(STEP);
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await dialog.getByRole('button', { name: 'Replace', exact: true }).click();
    await expect(dialog).toContainText('Your JSONata data was kept');
    await expect(dialog).toContainText('effect');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await openAdvanced(editor);
    await expect(editor.locator('#node-input-mustacheAltTags')).toBeHidden();
    await done(editor);
    expect(await exportNode(editor, 'action-jsonata')).toMatchObject({
        action: 'light.turn_on',
        entityId: ['light.hall'],
        actionFields: { brightness_pct: { type: 'value', value: 80 } },
        data: '{"brightness": 10}',
        dataType: 'jsonata',
    });
});

test('action shows where a templated target went', async ({ editor }) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-empty');
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await dialog
        .getByRole('textbox')
        .fill('action: light.turn_on\ntarget:\n  area_id: "{{ area }}"\n');
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(dialog).toContainText('target.area_id');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await done(editor);
    expect(await exportNode(editor, 'action-empty')).toMatchObject({
        areaId: [],
        data: '{\n  "area_id": "{{ area }}"\n}',
        dataType: 'json',
    });
});

test('action leaves the node unchanged when the paste cannot be read', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-jsonata');
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await dialog.getByRole('textbox').fill('action: [unclosed');
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(dialog.getByRole('alert')).not.toBeEmpty();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await done(editor);
    expect(await exportNode(editor, 'action-jsonata')).toMatchObject({
        action: 'light.turn_on',
        data: '{"brightness": 10}',
        dataType: 'jsonata',
    });
});

test('action words each paste it cannot take', async ({ editor }) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-empty');
    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    const alert = dialog.getByRole('alert');
    for (const [text, message] of [
        ['', 'Paste an action step first.'],
        ['action: [unclosed', 'The text is neither valid YAML nor valid JSON.'],
        [
            '- action: a.b\n- action: c.d',
            'Paste exactly one action step. A list is accepted only with one step.',
        ],
        ['hello', 'Expected one action step, not a plain value.'],
        [
            'data:\n  brightness_pct: 1',
            'The step has no action. Add an action: or service: key.',
        ],
    ]) {
        await dialog.getByRole('textbox').fill(text);
        await dialog
            .getByRole('button', { name: 'Import', exact: true })
            .click();
        await expect(alert).toHaveText(message);
    }
    // typing takes the message away
    await dialog.getByRole('textbox').fill(STEP);
    await expect(alert).toBeEmpty();
});

test('action takes back the replace question once the paste is edited', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-default');
    const opener = editor.locator('#ha-action-import');
    await opener.click();
    const dialog = importDialog(editor);
    const textbox = dialog.getByRole('textbox');
    const replace = dialog.getByRole('button', {
        name: 'Replace',
        exact: true,
    });
    await textbox.fill(STEP);
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await expect(dialog).toContainText('Not imported');
    await textbox.fill('action: light.turn_off');
    await expect(replace).toHaveCount(0);
    await expect(dialog.getByRole('alert')).toBeEmpty();
    await expect(dialog).not.toContainText('Not imported');
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await replace.click();
    // the textbox goes, and the focus stays on the button
    await expect(textbox).toHaveCount(0);
    const close = dialog.getByRole('button', { name: 'Close' });
    await expect(close).toBeFocused();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    await editor.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);

    // opened again it starts over
    await opener.click();
    await expect(textbox).toHaveValue('');
    await expect(textbox).toBeFocused();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        action: 'light.turn_off',
    });
});

test('action marks the fields Data sets as it is typed, retyped and imported', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-default');
    const marker = editor.locator('#action-fields .set-in-data');
    await openAdvanced(editor);
    const input = editor.locator('#node-input-data input');
    const setType = (type: string) =>
        editor.locator('#node-input-data').evaluate((el, type) => {
            (el as NRTypedInput).type = type;
            el.dispatchEvent(new Event('change', { bubbles: true }));
        }, type);

    await expect(marker).toHaveCount(0);
    await input.fill('{"brightness_pct": payload}');
    await expect(marker).toHaveText('Set in Data');
    // an expression isn't JSON
    await setType('json');
    await expect(marker).toHaveCount(0);
    await input.fill('{"brightness_pct": 5}');
    await expect(marker).toHaveText('Set in Data');
    await input.fill('');
    await expect(marker).toHaveCount(0);

    await editor.locator('#ha-action-import').click();
    const dialog = importDialog(editor);
    await dialog
        .getByRole('textbox')
        .fill(
            'action: light.turn_on\ndata:\n  brightness_pct: "{{ level }}"\n',
        );
    await dialog.getByRole('button', { name: 'Import', exact: true }).click();
    await dialog.getByRole('button', { name: 'Replace' }).click();
    await expect(marker).toHaveText('Set in Data');
});

test('action converts Data into fields, and Cancel undoes it', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, LIGHT_SERVICES);
    await openNode(editor, 'action-default');
    await openAdvanced(editor);
    const input = editor.locator('#node-input-data input');
    const row = editor.locator('#ha-action-convert-row');
    const button = editor.locator('#ha-action-convert');
    const reason = editor.locator('#ha-action-convert-reason');
    const marker = editor.locator('#action-fields .set-in-data');
    const number = editor.locator('#action-fields ha-ws-number-field input');

    // blank Data: no button
    await expect(row).toBeHidden();
    await input.fill('payload');
    await expect(button).toBeDisabled();
    await expect(reason).toContainText('plain object');
    await input.fill('{"brightness_pct": }');
    await expect(reason).toContainText("isn't a valid JSONata");
    await input.fill('($a := 1; {"brightness_pct": $a})');
    await expect(reason).toContainText('assigns a variable');
    const expression = '{"brightness_pct": payload, "effect": "{{ x }}"}';
    await input.fill(expression);
    await button.click();
    await expect(input).toHaveValue('{  "effect": "{{ x }}"}');
    await expect(marker).toHaveCount(0);
    await expect(
        editor.locator('#action-fields ha-ws-typed-input'),
    ).toBeVisible();
    await input.fill('{"brightness_pct": 5}');
    await editor.locator('#node-input-data').evaluate((el) => {
        (el as NRTypedInput).type = 'json';
        el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(button).toBeEnabled();
    await input.fill('  ');
    await expect(row).toBeHidden();
    await input.fill('{"brightness_pct": {{ level }}}');
    await expect(button).toBeDisabled();
    await expect(reason).toContainText("isn't valid JSON");
    await input.fill('{"effect": "x"}');
    await expect(button).toBeDisabled();
    await expect(reason).toContainText('No key');

    const data = '{"brightness_pct": "50", "effect": "{{ x }}"}';
    await input.fill(data);
    await button.click();
    await expect(input).toHaveValue('{  "effect": "{{ x }}"}');
    await expect(number).toHaveValue('50');
    await expect(marker).toHaveCount(0);
    await expect(button).toBeDisabled();

    await cancel(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        data: '',
        actionFields: {},
    });

    await openNode(editor, 'action-default');
    await openAdvanced(editor);
    await editor.locator('#node-input-data').evaluate((el, data) => {
        const typed = el as NRTypedInput;
        typed.type = 'json';
        typed.value = data;
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }, data);
    await button.click();
    await done(editor);
    const converted = {
        data: '{\n  "effect": "{{ x }}"\n}',
        dataType: 'json',
        actionFields: { brightness_pct: { type: 'value', value: 50 } },
    };
    expect(await exportNode(editor, 'action-default')).toMatchObject(converted);

    await openNode(editor, 'action-default');
    await expect(button).toBeDisabled();
    await expect(number).toHaveValue('50');
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject(converted);
});

test('action: Cancel restores stored Data after a conversion', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, {
        light: {
            turn_on: {
                fields: { brightness: { selector: { number: {} } } },
                target: {},
            },
        },
    });
    const before = await exportNode(editor, 'action-targets');
    await openNode(editor, 'action-targets');
    // stored JSON Data shows the button as the tray opens
    await editor.locator('#ha-action-convert').click();
    await expect(editor.locator('#node-input-data input')).toHaveValue('');
    await expect(editor.locator('#ha-action-convert-row')).toBeHidden();
    await cancel(editor);
    expect(await exportNode(editor, 'action-targets')).toEqual(before);
});

test('action suggests config entries by title and stores the id', async ({
    editor,
}) => {
    await editor.route('**/homeassistant/configEntries/**', (route) =>
        route.fulfill({
            json: {
                choices: [
                    { id: 'e1', name: 'Attic', domain: 'hue' },
                    { id: 'e2', name: 'Mailbox', domain: 'imap' },
                ],
            },
        }),
    );
    await seedCommsStores(editor);
    await publishServices(editor, {
        light: {
            turn_on: {
                fields: {
                    entry: {
                        name: 'Entry',
                        required: true,
                        selector: { config_entry: { integration: 'hue' } },
                    },
                },
            },
        },
    });
    await openNode(editor, 'action-default');
    const entry = editor.locator('#action-fields [data-control="entry"]');
    await entry.locator('input').click();
    await expect(entry.getByRole('option')).toHaveCount(1);
    await entry.getByRole('option', { name: /Attic/ }).click();
    await expect(entry.locator('#helper')).toHaveText('Attic');
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        actionFields: { entry: { type: 'value', value: 'e1' } },
    });
});

test('action shows every field while a target is dynamic', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, {
        light: {
            turn_on: {
                fields: {
                    effect: {
                        name: 'Effect',
                        filter: { supported_features: [4] },
                        selector: { text: {} },
                    },
                    transition: { selector: { number: {} } },
                },
                target: {},
            },
        },
    });
    // a template, then a sensor that doesn't support the effect
    await openNode(editor, 'action-dynamic-target');
    const form = editor.locator('#action-fields');
    await expect(form.locator('#include-transition')).toBeVisible();
    await expect(form.locator('#include-effect')).toBeVisible();
    // with only the sensor left, the field is filtered again
    await editor
        .locator('#target-list')
        .getByRole('button', { name: 'Remove' })
        .first()
        .click();
    await expect(form.locator('#include-effect')).toHaveCount(0);
    await expect(form.locator('#include-transition')).toBeVisible();
});

test('action filters fields by its targets with input overrides allowed', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await publishServices(editor, {
        light: {
            turn_on: {
                fields: {
                    effect: {
                        filter: { supported_features: [4] },
                        selector: { text: {} },
                    },
                    transition: { selector: { number: {} } },
                },
                target: {},
            },
        },
    });
    await openNode(editor, 'action-default');
    await editor.locator('#node-input-blockInputOverrides input').uncheck();
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject({
        blockInputOverrides: false,
    });

    await openNode(editor, 'action-default');
    const form = editor.locator('#action-fields');
    await expect(form.locator('#include-effect')).toBeVisible();
    const targets = editor.locator('#target-list');
    await targets.getByRole('button', { name: /add target/i }).click();
    await targets.getByRole('menuitem', { name: 'Entity' }).click();
    const entity = targets.locator('ha-ws-entity-selector');
    await entity.locator('.field').click();
    // a binary sensor, which doesn't support the effect
    await entity.getByRole('option', { name: /Front door/ }).click();
    await expect(form.locator('#include-effect')).toHaveCount(0);
    await expect(form.locator('#include-transition')).toBeVisible();
});

/** Pushes one message of a comms topic for a server. */
const publish = (
    editor: Page,
    type: string,
    data: unknown,
    serverId = 'e2e-server',
) =>
    editor.evaluate(
        ({ type, data, serverId }) => {
            (window as any).e2eComms.socket.dispatchEvent(
                new MessageEvent('message', {
                    data: JSON.stringify([
                        { topic: `homeassistant/${type}/${serverId}`, data },
                    ]),
                }),
            );
        },
        { type, data, serverId },
    );

test('action form follows another server, and only that one', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await receiveData(editor, 'e2e-server-other');
    const turnOn = (description: string, field: string) => ({
        light: {
            turn_on: {
                description,
                fields: { [field]: { selector: { number: {} } } },
                target: {},
            },
        },
    });
    await publishServices(editor, turnOn('First server', 'brightness'));
    await openNode(editor, 'action-default');
    const description = editor.locator('#ha-action-description');
    const include = (name: string) => editor.locator(`#include-${name}`);
    await expect(description).toHaveText('First server');
    await expect(include('brightness')).toBeVisible();

    // the editor ignores the server it already had while the tray opens
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');
    await expect(description).toBeHidden();
    await expect(editor.locator('#action-fields')).toBeHidden();

    await publish(
        editor,
        'services',
        turnOn('Second server', 'transition'),
        'e2e-server-other',
    );
    await expect(description).toHaveText('Second server');
    await expect(include('transition')).toBeVisible();

    await publishServices(editor, turnOn('First again', 'brightness'));
    await expect(description).toHaveText('Second server');
    await expect(include('brightness')).toHaveCount(0);
});

for (const [name, config, open] of [
    ['opens Advanced for a node with Data', { data: 'payload' }, true],
    [
        'opens Advanced for a node with a merge context',
        { mergeContext: 'options' },
        true,
    ],
    [
        'keeps Advanced folded for alternate tags alone',
        { mustacheAltTags: true },
        false,
    ],
] as const) {
    test(`action ${name}`, async ({ editor }) => {
        await receiveData(editor);
        await editor.evaluate((config) => {
            Object.assign(
                (window as any).RED.nodes.node('action-default'),
                config,
            );
        }, config);
        await openNode(editor, 'action-default');
        await expect(editor.locator('#action-advanced')).toHaveJSProperty(
            'open',
            open,
        );
    });
}

for (const [name, mergeContext, open] of [
    ['folds Advanced', '', false],
    ['keeps Advanced open for a merge context', 'options', true],
] as const) {
    test(`action ${name} once Convert empties Data`, async ({ editor }) => {
        await seedCommsStores(editor);
        await publishServices(editor, LIGHT_SERVICES);
        await editor.evaluate((mergeContext) => {
            Object.assign((window as any).RED.nodes.node('action-default'), {
                action: 'light.turn_on',
                data: '{"brightness_pct": 50}',
                dataType: 'json',
                mergeContext,
                mustacheAltTags: true,
            });
        }, mergeContext);
        await openNode(editor, 'action-default');
        const advanced = editor.locator('#action-advanced');
        await expect(advanced).toHaveAttribute('open', '');
        await editor.locator('#ha-action-convert').click();
        await expect(editor.locator('#node-input-data input')).toHaveValue('');
        await expect(advanced).toHaveJSProperty('open', open);
    });
}

test('action saves what is edited under Advanced', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'action-default');
    await openAdvanced(editor);
    const data = editor.locator('#node-input-data');
    await data.locator('.type-select button').click();
    await data.getByRole('option', { name: 'JSON', exact: true }).click();
    await data.locator('input').fill('{"a": 1}');
    await editor.locator('#node-input-mustacheAltTags input').check();
    await editor.locator('#node-input-mergeContext input').fill('options');
    await done(editor);
    const saved = {
        action: 'light.turn_on',
        data: '{"a": 1}',
        dataType: 'json',
        mustacheAltTags: true,
        mergeContext: 'options',
    };
    expect(await exportNode(editor, 'action-default')).toMatchObject(saved);

    await openNode(editor, 'action-default');
    await expect(
        editor.locator('#node-input-mustacheAltTags input'),
    ).toBeChecked();
    await done(editor);
    expect(await exportNode(editor, 'action-default')).toMatchObject(saved);
});

test('action marks a broken expression in a field', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'action-selector-fields');
    const form = editor.locator('#action-fields');
    await expect(form).not.toHaveClass(/input-error/);
    await form.locator('ha-ws-typed-input input').last().fill('(');
    await expect(form).toHaveClass(/input-error/);
    await done(editor);
    await expect
        .poll(() =>
            editor.evaluate(
                () =>
                    (window as any).RED.nodes.node('action-selector-fields')
                        .valid,
            ),
        )
        .toBe(false);
});
