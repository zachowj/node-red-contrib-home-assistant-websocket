import { expect } from '@playwright/test';

import { SERVER_ID } from './env';
import {
    expectTrayClosed,
    exportNode,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

const NODE_ID = 'tray-check';
const ELEMENT = '#tray-check-input';
// Locators pierce open shadow roots
const SHADOW_INPUT = `${ELEMENT} input#input`;

test.beforeEach(async ({ editor }) => {
    await openNode(editor, NODE_ID);
});

test('upgrades elements when the template is inserted', async ({ editor }) => {
    await expect(editor.locator(ELEMENT)).toHaveAttribute(
        'data-upgraded-on-prepare',
        'true',
    );
    const others = editor.locator('#tray-check-elements > *');
    await expect(others).toHaveCount(28);
    for (const element of await others.all()) {
        await expect(element).toHaveAttribute(
            'data-upgraded-on-prepare',
            'true',
        );
    }
});

test('lines lib rows up with the plain Node-RED rows', async ({ editor }) => {
    const box = async (selector: string) =>
        (await editor.locator(selector).boundingBox())!;
    const name = await box('#node-input-name');
    const nameLabel = await box('label[for="node-input-name"]');
    const text = await box('#tray-check-text input');
    const textLabel = await box('#tray-check-text label');
    const group = await box('#tray-check-compound .group');
    const after = await box('#tray-check-after');

    expect(textLabel.x).toBeCloseTo(nameLabel.x, 0);
    // lib controls start where the plain ones do, and take the rest of the row
    const form = await box('#dialog-form .form-row >> nth=0');
    for (const control of [text, group]) {
        expect(Math.abs(control.x - name.x)).toBeLessThanOrEqual(1);
        expect(
            Math.abs(control.x + control.width - (form.x + form.width)),
        ).toBeLessThanOrEqual(1);
    }
    expect(text.height).toBe(name.height);
    const units = await box('#tray-check-compound select');
    expect(units.height).toBe(name.height);
    expect(units.y).toBe(group.y);
    // The row after the lib rows starts where its own control is
    expect(Math.abs(after.x - name.x)).toBeLessThanOrEqual(1);
});

test('spaces lib rows like the plain Node-RED rows', async ({ editor }) => {
    const top = async (selector: string) =>
        (await editor.locator(selector).boundingBox())!.y;
    // A plain row is its 34px control plus Node-RED's 12px margin
    const pitch = await editor.locator('#node-input-name').evaluate((input) => {
        const row = input.parentElement!;
        return (
            row.offsetHeight + parseFloat(getComputedStyle(row).marginBottom)
        );
    });

    expect(pitch).toBe(46);
    expect(
        (await top('#tray-check-checkbox')) -
            (await top('#tray-check-text input')),
    ).toBeCloseTo(pitch, 0);
    expect(
        (await top('#tray-check-after')) -
            (await top('#tray-check-compound .group')),
    ).toBeCloseTo(pitch, 0);
});

test('shows and hides plain and lib rows with a field', async ({ editor }) => {
    const rows = editor.locator('.tray-check-shown');
    await expect(rows).toHaveCount(3);
    const expectShown = async (shown: boolean) => {
        for (const row of await rows.all()) {
            await expect(row).toBeVisible({ visible: shown });
        }
    };
    await expectShown(false);

    await editor.locator('#tray-check-show').check();
    await expectShown(true);
    for (const row of await rows.all()) {
        await expect(row).toHaveCSS('display', 'block');
    }

    await editor.locator('#tray-check-show').uncheck();
    await expectShown(false);

    // A change only jQuery announces, as Node-RED does
    await editor.evaluate(() =>
        (window as any)
            .$('#tray-check-show')
            .prop('checked', true)
            .trigger('change'),
    );
    await expectShown(true);
});

test('keeps properties set in oneditprepare', async ({ editor }) => {
    await expect(editor.locator(SHADOW_INPUT)).toHaveValue('stored value');
    await expect(editor.locator(ELEMENT)).toHaveJSProperty(
        'value',
        'stored value',
    );
});

test('Ctrl+Enter in a shadow input presses Done', async ({ editor }) => {
    await editor.locator(SHADOW_INPUT).fill('typed value');
    await editor.locator(SHADOW_INPUT).press('Control+Enter');

    await expectTrayClosed(editor);
    expect((await exportNode(editor, NODE_ID)).value).toBe('typed value');
});

// Node-RED's tray Cancel shortcut is Ctrl+Escape, on both supported versions
test('Ctrl+Escape in a shadow input presses Cancel', async ({ editor }) => {
    await editor.locator(SHADOW_INPUT).fill('typed value');
    await editor.locator(SHADOW_INPUT).press('Control+Escape');

    await expectTrayClosed(editor);
    expect((await exportNode(editor, NODE_ID)).value).toBe('stored value');
});

test('follows a changed --red-ui-* token', async ({ editor }) => {
    const container = editor.locator(`${ELEMENT} .typed-input-container`);
    await expect(container).not.toHaveCSS('background-color', 'rgb(1, 2, 3)');

    await editor.evaluate(() =>
        document.documentElement.style.setProperty(
            '--red-ui-form-input-background',
            'rgb(1, 2, 3)',
        ),
    );

    await expect(container).toHaveCSS('background-color', 'rgb(1, 2, 3)');
});

test('fills a picker from the comms stores, given a server id', async ({
    editor,
}) => {
    const picker = editor.locator('#tray-check-elements ha-ws-entity-selector');
    await picker.evaluate((element, serverId) => {
        Object.assign(element, {
            serverId,
            value: 'sensor.kitchen_temperature',
        });
    }, SERVER_ID);
    await expect(picker.locator('#control .name')).toHaveText(
        'sensor.kitchen_temperature',
    );

    await seedCommsStores(editor);

    await expect(picker.locator('#control .name')).toHaveText(
        'Kitchen temperature',
    );
    await expect(picker.locator('.status')).toHaveCount(0);
});
