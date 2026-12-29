import { expect, type Page } from '@playwright/test';

import {
    box,
    done,
    expectAligned,
    expectFullWidth,
    exportNode,
    openNode,
    pickOption,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

const propertyInput = (page: Page) =>
    page.locator('#node-input-property').getByRole('combobox');

async function pick(page: Page, selector: string, text: string) {
    await page.locator(`${selector} .field`).click();
    await page
        .locator(`${selector} [role="option"]`)
        .filter({ hasText: text })
        .first()
        .click();
}

/** Types text that is no item into a picker and takes the "Use …" row. */
async function use(page: Page, selector: string, text: string) {
    await page.locator(`${selector} .field`).click();
    await page.locator(`${selector} .search input`).fill(text);
    await page.locator(`${selector} [role="option"]`).last().click();
}

test('get-history: saves what the user picks and types', async ({ editor }) => {
    await seedCommsStores(editor);
    const id = 'get-history-default';
    await openNode(editor, id);
    await pick(editor, '#node-input-entityId', 'Front door');
    const location = editor.locator('#node-input-outputLocation');
    await location.locator('input').fill('history');

    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        entityId: 'binary_sensor.front_door',
        entityIdType: 'equals',
        outputLocation: 'history',
        outputLocationType: 'msg',
    });
});

test('get-history: clears the picked entity', async ({ editor }) => {
    await seedCommsStores(editor);
    const id = 'get-history-equals';
    await openNode(editor, id);
    await editor.locator('#node-input-entityId .clear').click();

    await done(editor);
    expect(await exportNode(editor, id)).toMatchObject({ entityId: '' });
});

test('get-history: takes a pattern, and marks none as not found', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    const id = 'get-history-default';
    await openNode(editor, id);
    const marked = editor.locator('#node-input-entityId .not-found');

    await use(editor, '#node-input-entityId', '^sensor\\.');
    await expect(marked).toBeVisible();
    await editor.locator('#node-input-entityIdType').selectOption('regex');
    await expect(marked).toHaveCount(0);

    // the pattern is typed, with its matches listed below
    const entity = editor.locator('#node-input-entityId');
    await expect(entity.getByRole('textbox')).toHaveValue('^sensor\\.');
    await entity.locator('summary').click();
    await expect(entity.getByRole('option').first()).toContainText('sensor');

    await done(editor);
    expect(await exportNode(editor, id)).toMatchObject({
        entityId: '^sensor\\.',
        entityIdType: 'regex',
    });
});

test('get-history: shows the output location only for an array', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'get-history-regex');
    const row = editor.locator('#get-history-output-location');
    await expect(row).toBeHidden();
    await pickOption(editor, '#node-input-outputType', 'array');
    await expect(row).toBeVisible();
});

test('get-history: opens on a stored pattern as a typed one', async ({
    editor,
}) => {
    await openNode(editor, 'get-history-regex');
    await expect(
        editor.locator('#node-input-entityId').getByRole('textbox'),
    ).toHaveValue('^sensor\\.kitchen_.*$');
});

test('get-history: shows the relative time or the two dates', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'get-history-equals');
    const relative = editor.locator('#node-input-relativeTime');
    const start = editor.locator('#node-input-startDate');
    const end = editor.locator('#node-input-endDate');
    await expect(relative).toBeHidden();
    await expect(start).toBeVisible();
    await expect(end).toBeVisible();

    await editor.locator('#node-input-useRelativeTime input').check();
    await expect(relative).toBeVisible();
    await expect(start).toBeHidden();
    await expect(end).toBeHidden();
});

test('time: saves a picked entity and a typed property', async ({ editor }) => {
    await seedCommsStores(editor);
    const id = 'time-default';
    await openNode(editor, id);
    await pick(editor, '#node-input-entityId', 'Front door');
    await propertyInput(editor).fill('attributes.friendly_name');
    await editor
        .getByRole('textbox', { name: 'Offset', exact: true })
        .fill('5');

    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        entityId: 'binary_sensor.front_door',
        property: 'attributes.friendly_name',
        offset: '5',
    });
});

test('time: says that an empty entity is required', async ({ editor }) => {
    await openNode(editor, 'time-empty-values');
    await expect(editor.locator('#node-input-entityId #error')).toHaveText(
        'Required',
    );
});

test('time: shows the days only when repeating daily', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'time-default');
    const days = editor.locator('#days-of-the-week');
    await expect(days).toBeHidden();

    await editor.locator('#node-input-repeatDaily input').check();
    await expect(days).toBeVisible();
});

test('time: suggests the properties of the picked entity', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'time-default');
    await propertyInput(editor).fill('friendly');
    await expect(
        editor.locator('#node-input-property [role="option"]'),
    ).toContainText(['attributes.friendly_name']);
});

test('zone: saves picked and typed ids, cleaned up', async ({ editor }) => {
    await seedCommsStores(editor);
    const id = 'zone-default';
    await openNode(editor, id);
    const list = editor.locator('#zone-entities');
    const add = list.getByRole('button', { name: 'Add' });
    const rows = list.locator('ha-ws-entity-selector');

    // a repeat, a blank row and a typed id with a space
    await add.click();
    await rows.nth(1).locator('.field').click();
    await rows
        .nth(1)
        .locator('[role="option"]')
        .filter({ hasText: 'Alex' })
        .click();
    await add.click();
    await add.click();
    await rows.nth(3).locator('.field').click();
    await rows.nth(3).locator('.search input').fill('person. new');
    await rows.nth(3).locator('[role="option"]').last().click();

    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        entities: ['person.alex', 'person.new'],
        zones: ['zone.home'],
    });
});

test('zone: says that a list with no value is required', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'zone-default');
    const list = editor.locator('#zone-entities');
    const rows = list.getByRole('list');
    const error = list.locator('#error');
    const zonesError = editor.locator('#zone-zones #error');
    await expect(list.locator('.field')).toContainText('Alex');
    await expect(error).toHaveCount(0);
    await expect(zonesError).toHaveCount(0);
    await expect(rows).not.toHaveAttribute('aria-invalid');

    // removing the last value brings it up, and a blank row keeps it
    await list.getByRole('button', { name: 'Remove' }).click();
    await expect(error).toHaveText('Required');
    await list.getByRole('button', { name: 'Add' }).click();
    await expect(error).toHaveText('Required');
    await expect(rows).toHaveAttribute('aria-invalid', 'true');
    await expect(rows).toHaveAttribute('aria-required', 'true');
    await expect(rows).toHaveAccessibleDescription('Required');
    await expect(zonesError).toHaveCount(0);

    await list.locator('.field').click();
    await list.locator('[role="option"]').filter({ hasText: 'Alex' }).click();
    await expect(error).toHaveCount(0);
    await expect(rows).not.toHaveAttribute('aria-invalid');
});

test('zone: each list offers its own domains', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'zone-default');
    for (const [list, names] of [
        ['#zone-entities', ['Alex', 'Phone']],
        ['#zone-zones', ['Home', 'Work']],
    ] as const) {
        await editor.locator(`${list} .field`).click();
        await expect(editor.locator(`${list} [role="option"]`)).toContainText([
            ...names,
        ]);
        await expect(editor.locator(`${list} [role="option"]`)).toHaveCount(2);
        await editor.keyboard.press('Escape');
    }
});

test('zone: the pickers follow the server row', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'zone-default');
    const entity = editor.locator('#zone-entities .field');
    await expect(entity).toContainText('Alex');

    // the listener on the server row is attached late, to skip the first fill
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');

    await expect(entity).toContainText('person.alex');
    await expect(entity).not.toContainText('Alex');
});

test("zone: a list row's picker closes when it scrolls out of view", async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'zone-many');
    const field = editor.locator('#zone-entities .field').first();
    await field.click();
    await expect(field).toHaveAttribute('aria-expanded', 'true');

    // a short tray, scrolled to its end
    await editor.locator('#dialog-form').evaluate((form) => {
        const body = form.closest('.red-ui-tray-body') as HTMLElement;
        body.style.height = '150px';
        body.scrollTop = body.scrollHeight;
    });

    await expect(field).toHaveAttribute('aria-expanded', 'false');
});

for (const [id, libRow] of [
    ['get-history-default', '#get-history-entity .group'],
    ['time-default', '#time-offset .group'],
    ['zone-default', '#zone-entities .box'],
] as const) {
    test(`${id}: uses the full width of the tray`, async ({ editor }) => {
        await expectFullWidth(editor, id, libRow, ['#node-input-name']);
    });
}

test('lines the converted rows up with the plain ones', async ({ editor }) => {
    await openNode(editor, 'get-history-default');
    await expectAligned(editor, [
        '#node-input-entityIdType',
        '#node-input-outputLocation .typed-input-container',
    ]);
    const type = await box(editor, '#node-input-entityIdType');
    const field = await box(editor, '#node-input-entityId .field');
    expect(field.y).toBe(type.y);
    expect(field.height).toBe(type.height);
});
