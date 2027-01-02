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
    await expect(others).not.toHaveCount(0);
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
    const text = await box('#node-input-topic input');
    const textLabel = await box('#node-input-topic label');
    const select = await box('#node-input-mode button');
    const group = await box('#tray-check-compound .group');
    const after = await box('#tray-check-after');

    expect(textLabel.x).toBeCloseTo(nameLabel.x, 0);
    // lib controls start where the plain ones do, and take the rest of the row
    const form = await box('#dialog-form .form-row >> nth=0');
    for (const control of [text, select, group]) {
        expect(Math.abs(control.x - name.x)).toBeLessThanOrEqual(1);
        expect(
            Math.abs(control.x + control.width - (form.x + form.width)),
        ).toBeLessThanOrEqual(1);
    }
    expect(text.height).toBe(name.height);
    expect(select.height).toBe(name.height);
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
        (await top('#node-input-topic input')) -
            (await top('#node-input-mode button')),
    ).toBeCloseTo(pitch, 0);
    expect(
        (await top('#node-input-initial')) -
            (await top('#node-input-topic input')),
    ).toBeCloseTo(pitch, 0);
    expect(
        (await top('#tray-check-after')) -
            (await top('#tray-check-compound .group')),
    ).toBeCloseTo(pitch, 0);
});

test('fills lib rows by id, and saves what the user changes', async ({
    editor,
}) => {
    const mode = editor.locator('#node-input-mode button');
    const topic = editor.locator('#node-input-topic input');
    const initial = editor.locator('#node-input-initial input');
    await expect(mode).toHaveText('Get');
    await expect(topic).toHaveValue('stored topic');
    await expect(initial).not.toBeChecked();

    await mode.click();
    await editor.getByRole('option', { name: 'Set' }).click();
    await topic.fill('typed topic');
    await initial.check();
    await editor.locator('#node-dialog-ok').click();
    await expectTrayClosed(editor);

    expect(await exportNode(editor, NODE_ID)).toMatchObject({
        mode: 'set',
        topic: 'typed topic',
        initial: true,
    });
});

test('draws a lib checkbox as a switch at the right edge', async ({
    editor,
}) => {
    const initial = editor.locator('#node-input-initial input');
    const row = (await editor.locator('#node-input-initial').boundingBox())!;
    const box = (await initial.boundingBox())!;

    expect([box.width, box.height]).toStrictEqual([34, 18]);
    expect(box.x + box.width).toBeCloseTo(row.x + row.width, 0);

    await initial.press(' ');
    await expect(initial).toBeChecked();
});

test('takes lib row labels and placeholders from data-i18n', async ({
    editor,
}) => {
    await expect(editor.locator('#node-input-mode label')).toHaveText('Mode');
    await expect(editor.locator('#node-input-topic label')).toHaveText('Topic');
    await expect(editor.locator('#node-input-initial label')).toHaveText(
        'Output initially',
    );
    await expect(editor.locator('#node-input-topic input')).toHaveAttribute(
        'placeholder',
        'All topics',
    );
});

test("shows Node-RED's invalid mark on lib rows", async ({ editor }) => {
    const error = 'rgb(214, 97, 95)';
    const mode = editor.locator('#node-input-mode button');
    const topic = editor.locator('#node-input-topic input');
    const initial = editor.locator('#node-input-initial input');
    const marked = async (row: string, shown: boolean) => {
        await expect(editor.locator(row)).toHaveClass(
            shown ? /input-error/ : /^(?!.*input-error)/,
        );
    };

    await mode.click();
    await editor.getByRole('option', { name: 'Invalid' }).click();
    await marked('#node-input-mode', true);
    await expect(mode).toHaveCSS('border-top-color', error);

    await topic.fill('invalid');
    // Node-RED revalidates on `change`, which the input fires as it is left
    await topic.blur();
    await marked('#node-input-topic', true);
    await expect(topic).toHaveCSS('border-top-color', error);
    await topic.fill('valid');
    // Node-RED revalidates on `change`, which the input fires as it is left
    await topic.blur();
    await marked('#node-input-topic', false);
    await expect(topic).not.toHaveCSS('border-top-color', error);

    const ring = new RegExp(error.replace(/[()]/g, '\\$&'));
    await initial.check();
    await marked('#node-input-initial', true);
    await expect(initial).toHaveCSS('box-shadow', ring);
    await initial.uncheck();
    await marked('#node-input-initial', false);
    await expect(initial).toHaveCSS('box-shadow', 'none');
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

// Node-RED's keyboard handler sits on `window`, where the target of a key typed
// in a component is its host element, not the input
test('leaves AltGr and Option characters to lib inputs', async ({ editor }) => {
    await editor.evaluate(() => {
        const number = document.createElement('ha-ws-number-field');
        number.id = 'tray-check-number';
        document.getElementById('dialog-form')!.append(number);
    });
    // Whether a Node-RED shortcut took the key, so it was never typed.
    // Playwright's keyboard can't set AltGraph, so the event is made here.
    const taken = (selector: string, keys: KeyboardEventInit) =>
        editor.locator(selector).evaluate((input, keys) => {
            const event = new KeyboardEvent('keydown', {
                bubbles: true,
                cancelable: true,
                composed: true,
                ...keys,
            });
            input.dispatchEvent(event);
            return event.defaultPrevented;
        }, keys);
    // AltGr+L on Windows, a Polish `ł`: Ctrl+Alt+L clears the debug messages
    const altGr = {
        keyCode: 76,
        ctrlKey: true,
        altKey: true,
        modifierAltGraph: true,
    };
    // Option+Shift+P on macOS, `∏`: Alt+Shift+P opens the palette manager
    const option = { keyCode: 80, altKey: true, shiftKey: true };

    for (const selector of [
        SHADOW_INPUT,
        '#node-input-topic input',
        '#tray-check-number input',
        '#node-input-name',
    ]) {
        expect(await taken(selector, altGr), selector).toBe(false);
        expect(await taken(selector, option), selector).toBe(false);
    }

    // Shortcuts still work from a lib input
    expect(
        await taken(SHADOW_INPUT, { keyCode: 76, ctrlKey: true, altKey: true }),
    ).toBe(true);
});

test('shows the get entities condition types', async ({ editor }) => {
    await expect(
        editor.locator('#tray-check-search .condition-type-label'),
    ).toHaveText(['Entity being tested', 'Device', 'Area', 'Floor', 'Label'], {
        useInnerText: false,
    });
});
