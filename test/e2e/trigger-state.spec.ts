import { expect, Locator, Page } from '@playwright/test';

import {
    done,
    expectFullWidth,
    exportNode,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

test('saves the targets without blanks or repeats', async ({ editor }) => {
    const id = 'trigger-state-empty-lists';
    await seedCommsStores(editor);
    await openNode(editor, id);

    const targets = editor.locator('ha-ws-target-list');
    const addSubstring = targets.getByRole('button', { name: 'Add substring' });
    // one repeated and one blank
    await addSubstring.click();
    await targets.getByRole('textbox').last().fill('kitchen');
    await addSubstring.click();
    await targets.getByRole('textbox').last().fill('kitchen');
    await addSubstring.click();
    await targets.getByRole('button', { name: 'Add entity' }).click();
    const entity = targets.locator('ha-ws-entity-selector');
    await entity.locator('.field').click();
    await entity
        .locator('[role="option"]')
        .filter({ hasText: 'Front door' })
        .first()
        .click();

    await done(editor);

    expect((await exportNode(editor, id)).entities).toStrictEqual({
        entity: ['binary_sensor.front_door'],
        substring: ['kitchen'],
        regex: [],
    });
});

test('the target list follows the server row', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'trigger-state-default');
    const field = editor.locator('ha-ws-target-list .field');
    await expect(field).toContainText('Kitchen temperature');

    // the listener on the server row is attached late, to skip the first fill
    await editor.waitForTimeout(600);
    await editor.locator('#node-input-server').selectOption('e2e-server-other');

    await expect(field).toContainText('sensor.kitchen_temperature');
    await expect(field).not.toContainText('Kitchen temperature');
});

test('the Node-RED rows end where the lib rows do', async ({ editor }) => {
    await expectFullWidth(
        editor,
        'trigger-state-default',
        'ha-ws-target-list',
        ['#node-input-name'],
    );
});

const rows = (editor: Page) => editor.locator('#constraint-list li.row');

/** The row's control of that name: a button for a select. */
const select = (row: Locator, label: string) =>
    row.getByRole('button', { name: new RegExp(`^${label}: `) });

async function pick(row: Locator, label: string, option: string) {
    await select(row, label).click();
    await row.getByRole('option', { name: option, exact: true }).click();
}

const targetEntity = (row: Locator) =>
    row.getByRole('combobox', { name: 'Target entity' });
const property = (row: Locator) =>
    row.getByRole('combobox', { name: 'Property', exact: true });
const value = (row: Locator) => row.getByRole('textbox', { name: 'Value' });

async function savedConstraints(editor: Page, id: string) {
    await done(editor);
    return (await exportNode(editor, id)).constraints as Record<
        string,
        unknown
    >[];
}

test('an added condition saves the defaults', async ({ editor }) => {
    await openNode(editor, 'trigger-state-empty-lists');
    await editor
        .locator('#constraint-list')
        .getByRole('button', { name: 'add' })
        .click();

    expect(
        await savedConstraints(editor, 'trigger-state-empty-lists'),
    ).toStrictEqual([
        {
            targetType: 'this_entity',
            targetValue: '',
            propertyType: 'current_state',
            propertyValue: 'new_state.state',
            comparatorType: 'is',
            comparatorValueDatatype: 'str',
            comparatorValue: '',
        },
    ]);
});

test('this entity takes no target and alone offers previous state', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'trigger-state-default');
    const row = rows(editor);
    await expect(targetEntity(row)).toBeDisabled();

    await pick(row, 'Target', 'entity id');
    await select(row, 'Property type').click();
    await expect(row.getByRole('option')).toHaveText([
        'current state',
        'property',
    ]);
    await editor.keyboard.press('Escape');
    await targetEntity(row).click();
    await row.getByRole('option').filter({ hasText: 'Front door' }).click();

    // back to this entity: the target is cleared
    await pick(row, 'Target', 'this entity');
    await expect(targetEntity(row)).toBeDisabled();
    await pick(row, 'Property type', 'previous state');
    // and another target takes previous state away
    await pick(row, 'Target', 'entity id');
    await expect(select(row, 'Property type')).toContainText('current state');

    expect(
        await savedConstraints(editor, 'trigger-state-default'),
    ).toMatchObject([
        {
            targetType: 'entity_id',
            targetValue: '',
            propertyType: 'current_state',
            propertyValue: 'new_state.state',
        },
    ]);
});

test('current and previous state take no property', async ({ editor }) => {
    await openNode(editor, 'trigger-state-default');
    const row = rows(editor);
    await expect(property(row)).toBeDisabled();

    await pick(row, 'Property type', 'property');
    // the state's own path doesn't become the property
    await expect(property(row)).toHaveValue('');
    await property(row).fill('attributes.typed');
    await pick(row, 'Property type', 'previous state');
    await expect(property(row)).toBeDisabled();
    await expect(property(row)).toHaveValue('');

    expect(
        await savedConstraints(editor, 'trigger-state-default'),
    ).toMatchObject([
        { propertyType: 'previous_state', propertyValue: 'old_state.state' },
    ]);
});

test('property suggestions are prefixed for this entity only', async ({
    editor,
}) => {
    await openNode(editor, 'trigger-state-default');
    const row = rows(editor);
    await pick(row, 'Property type', 'property');
    // the data arrives while the node is open
    await seedCommsStores(editor);
    await property(row).fill('friendly');
    await expect(row.getByRole('option')).toHaveText([
        'new_state.attributes.friendly_name',
        'old_state.attributes.friendly_name',
    ]);
    await editor.keyboard.press('Escape');

    await pick(row, 'Target', 'entity id');
    await property(row).fill('friendly');
    await expect(row.getByRole('option')).toHaveText([
        'attributes.friendly_name',
    ]);
});

test('the value offers the condition types', async ({ editor }) => {
    await openNode(editor, 'trigger-state-default');
    const row = rows(editor);
    await select(row, 'Value').click();
    await expect(row.getByRole('option')).toHaveText([
        'string',
        'number',
        'boolean',
        'regular expression',
        'expression',
        'entity.',
        'prev entity.',
        'Home Assistant State Boolean',
    ]);
    await row.getByRole('option', { name: 'entity.', exact: true }).click();
    await value(row).fill('attributes.friendly_name');

    expect(
        await savedConstraints(editor, 'trigger-state-default'),
    ).toMatchObject([
        {
            comparatorValueDatatype: 'entity',
            comparatorValue: 'attributes.friendly_name',
        },
    ]);
});

test('conditions can be edited with the keyboard only', async ({ editor }) => {
    await openNode(editor, 'trigger-state-empty-lists');
    const list = editor.locator('#constraint-list');
    const add = list.getByRole('button', { name: 'add' });
    await add.press('Enter');
    const row = rows(editor);
    const press = (key: string) => editor.keyboard.press(key);

    await select(row, 'Target').focus();
    await press('Enter');
    await press('ArrowDown');
    await press('Enter');
    await expect(select(row, 'Target')).toContainText('entity id');

    await press('Tab');
    await expect(targetEntity(row)).toBeFocused();
    await press('Enter');
    await editor.keyboard.type('sensor.typed');
    await press('Enter');
    await expect(targetEntity(row)).toContainText('sensor.typed');

    await press('Tab'); // the target's copy button
    await press('Tab');
    await expect(select(row, 'Property type')).toBeFocused();
    await press('Enter');
    await press('End');
    await press('Enter');
    await press('Tab');
    await expect(property(row)).toBeFocused();
    await editor.keyboard.type('state');
    await press('Tab');

    await expect(select(row, 'Comparator')).toBeFocused();
    await press('Enter');
    await press('ArrowDown');
    await press('Enter');

    await press('Tab'); // the value's type
    await expect(select(row, 'Value')).toBeFocused();
    await press('Tab');
    await expect(value(row)).toBeFocused();
    await editor.keyboard.type('on');
    await press('Tab');
    await expect(row.getByRole('button', { name: 'Remove' })).toBeFocused();
    await press('Tab');
    await expect(add).toBeFocused();

    // a second row, removed again, leaves focus in the list
    await add.press('Enter');
    await expect(rows(editor)).toHaveCount(2);
    await rows(editor)
        .last()
        .getByRole('button', { name: 'Remove' })
        .press('Enter');
    await expect(
        rows(editor).getByRole('button', { name: 'Remove' }),
    ).toBeFocused();

    expect(
        await savedConstraints(editor, 'trigger-state-empty-lists'),
    ).toStrictEqual([
        {
            targetType: 'entity_id',
            targetValue: 'sensor.typed',
            propertyType: 'property',
            propertyValue: 'state',
            comparatorType: 'is_not',
            comparatorValueDatatype: 'str',
            comparatorValue: 'on',
        },
    ]);
});

test('the conditions list ends where the Node-RED rows do', async ({
    editor,
}) => {
    await expectFullWidth(editor, 'trigger-state-default', '#constraint-list', [
        '#node-input-name',
    ]);
});
