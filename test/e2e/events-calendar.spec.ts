import { expect, type Page } from '@playwright/test';

import {
    expectTrayClosed,
    exportNode,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

const picker = (page: Page) =>
    page.getByRole('combobox', { name: 'Calendar', exact: true });

async function done(page: Page) {
    await page.locator('#node-dialog-ok').click();
    await expectTrayClosed(page);
}

test('the calendar picker offers calendars and stores the pick', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'events-calendar-empty-values');
    // Node-RED's validation marks the required, empty field
    await expect(picker(editor)).toHaveAttribute('aria-invalid', 'true');

    await picker(editor).click();
    const options = editor.locator('#node-input-entityId [role="option"]');
    await expect(options).toHaveCount(1);
    await options.filter({ hasText: 'Family' }).click();

    await expect(picker(editor)).not.toHaveAttribute('aria-invalid', 'true');
    await done(editor);
    expect(
        (await exportNode(editor, 'events-calendar-empty-values')).entityId,
    ).toBe('calendar.family');
});

test('says under an empty required field that it is required', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'events-calendar-empty-values');
    const calendarError = editor.locator('#node-input-entityId #error');
    const offsetError = editor.locator('#events-calendar-offset #error');
    const offset = editor.getByRole('textbox', { name: 'Offset', exact: true });
    await expect(calendarError).toHaveText('Required');
    await expect(picker(editor)).toHaveAccessibleDescription('Required');
    await expect(offsetError).toHaveText('Required');
    await expect(
        editor.getByRole('group', { name: 'Offset' }),
    ).toHaveAccessibleDescription('Required');

    // the units are fine as they are
    await expect(
        editor.getByRole('combobox', { name: 'Offset units' }),
    ).not.toHaveAttribute('aria-invalid', 'true');

    await picker(editor).click();
    await editor.locator('#node-input-entityId [role="option"]').click();
    await expect(calendarError).toHaveCount(0);

    await offset.fill('5');
    await expect(offsetError).toHaveCount(0);
    await offset.fill('');
    await expect(offsetError).toHaveText('Required');
});

test('shows no error on a filled-in node', async ({ editor }) => {
    await openNode(editor, 'events-calendar-default');
    await expect(editor.locator('#node-input-entityId #error')).toHaveCount(0);
    await expect(editor.locator('#events-calendar-offset #error')).toHaveCount(
        0,
    );
});

test('the calendar picker follows the server row', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'events-calendar-default');
    await expect(picker(editor)).toContainText('Family');

    // the listener on the server row is attached late, to skip the first fill
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');

    // the other server has sent no data, and the stored id stays
    await expect(picker(editor)).toContainText('calendar.family');
    await expect(editor.locator('#node-input-entityId .status')).toContainText(
        'No data from Home Assistant yet',
    );
});

test('saves what the user types into the converted rows', async ({
    editor,
}) => {
    const id = 'events-calendar-default';
    await openNode(editor, id);
    await editor
        .getByRole('textbox', { name: 'Offset', exact: true })
        .fill('20');
    await editor
        .getByRole('textbox', { name: 'Filter', exact: true })
        .fill('Bin');
    await editor
        .getByRole('combobox', { name: 'Offset units' })
        .selectOption('hours');
    const outputs = editor.locator('ha-ws-output-properties');
    await outputs.getByRole('button', { name: 'Add' }).click();
    await outputs.getByRole('combobox', { name: 'Property' }).last().fill('x');

    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        offset: '20',
        offsetType: 'num',
        offsetUnits: 'hours',
        filter: 'Bin',
        filterType: 'str',
        outputProperties: [
            { property: 'payload', valueType: 'calendarItem' },
            {
                property: 'x',
                propertyType: 'msg',
                value: '',
                valueType: 'str',
            },
        ],
    });
});

test('shows a short property name in full', async ({ editor }) => {
    await openNode(editor, 'events-calendar-default');
    const input = editor
        .locator('ha-ws-output-properties')
        .getByRole('combobox', { name: 'Property' });
    await expect(input).toHaveValue('payload');
    expect(
        await input.evaluate(
            (element) => element.scrollWidth <= element.clientWidth,
        ),
    ).toBe(true);
});

test('keeps a long option label inside its field', async ({ editor }) => {
    await openNode(editor, 'events-calendar-text-values');
    // "milliseconds since epoch", the longest label of a date output
    const field = editor
        .locator('ha-ws-output-properties ha-ws-typed-input')
        .filter({ hasText: 'milliseconds' });
    const host = (await field.boundingBox())!;
    const button = (await field
        .locator('ha-ws-select.option-select button')
        .boundingBox())!;

    expect(button.x + button.width).toBeLessThanOrEqual(host.x + host.width);
});

const box = async (page: Page, selector: string) =>
    (await page.locator(selector).first().boundingBox())!;

test('gives every control the height of the plain rows', async ({ editor }) => {
    // jsonata offset: its typed input also has the expand button
    await openNode(editor, 'events-calendar-jsonata');
    const { height } = await box(editor, '#node-input-name');
    for (const selector of [
        '#node-input-entityId .field',
        '#node-input-offset .typed-input-container',
        '#node-input-offsetUnits',
        '#node-input-filter .typed-input-container',
        'ha-ws-output-properties .typed-input-container',
    ]) {
        expect((await box(editor, selector)).height, selector).toBe(height);
    }
});

test('lets the converted rows use the full width of the tray', async ({
    editor,
}) => {
    await openNode(editor, 'events-calendar-default');
    // as when the tray is dragged wider
    await editor
        .locator('#dialog-form')
        .evaluate((form) => (form.style.width = '900px'));
    const name = await box(editor, '#node-input-name');
    const outputs = await box(editor, 'ha-ws-output-properties');
    const right = outputs.x + outputs.width;

    for (const selector of [
        '#node-input-entityId .input-row',
        '#events-calendar-offset .group',
        '#events-calendar-filter .group',
    ]) {
        const control = await box(editor, selector);
        expect(Math.abs(control.x - name.x), selector).toBeLessThanOrEqual(1);
        expect(
            Math.abs(control.x + control.width - right),
            selector,
        ).toBeLessThanOrEqual(1);
    }
    // and so do the rows Node-RED draws itself. The server is a select and its
    // buttons in a wrapper
    for (const selector of [
        '#node-input-name',
        '.form-row:has(#node-input-server) > div',
        '#node-input-eventType',
    ]) {
        const control = await box(editor, selector);
        expect(Math.abs(control.x - name.x), selector).toBeLessThanOrEqual(1);
        expect(
            Math.abs(control.x + control.width - right),
            selector,
        ).toBeLessThanOrEqual(1);
    }
    // the units keep their size: the extra room is the value's
    expect(
        (await box(editor, '#node-input-offsetUnits')).width,
    ).toBeLessThanOrEqual(120);
});
