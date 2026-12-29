import { expect, Locator, Page } from '@playwright/test';

import {
    done,
    expectFullWidth,
    exportNode,
    openNode,
    receiveData,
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

test('the input follows its checkbox', async ({ editor }) => {
    await receiveData(editor);
    const id = 'trigger-state-default';
    for (const [checked, inputs] of [
        [true, 1],
        [false, 0],
    ] as const) {
        await openNode(editor, id);
        await editor
            .locator('#node-input-enableInput input')
            .setChecked(checked);
        await done(editor);
        expect((await exportNode(editor, id)).inputs).toBe(inputs);
    }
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
const value = (row: Locator) =>
    row.getByRole('textbox', { name: 'Value', exact: true });

async function savedConstraints(editor: Page, id: string) {
    await done(editor);
    return (await exportNode(editor, id)).constraints as Record<
        string,
        unknown
    >[];
}

test('an added condition saves the defaults', async ({ editor }) => {
    await receiveData(editor);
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
    await receiveData(editor);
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
    await receiveData(editor);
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
    await receiveData(editor);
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

test('the value types of a condition follow its comparator', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'trigger-state-default');
    const row = rows(editor);
    await pick(row, 'Comparator', 'in');
    await pick(row, 'Value', 'Home Assistant State Boolean');

    await pick(row, 'Comparator', '>');
    await select(row, 'Value').click();
    await expect(row.getByRole('option')).toHaveText([
        'number',
        'expression',
        'entity.',
        'prev entity.',
    ]);
    await editor.keyboard.press('Escape');

    expect(
        await savedConstraints(editor, 'trigger-state-default'),
    ).toMatchObject([{ comparatorType: 'gt', comparatorValueDatatype: 'num' }]);
});

test('conditions can be edited with the keyboard only', async ({ editor }) => {
    await receiveData(editor);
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

const outputRows = (editor: Page) => editor.locator('#output-list li.row');

const messageValue = (row: Locator) =>
    row.getByRole('textbox', { name: 'Message value' });

const addOutput = (editor: Page) =>
    editor.locator('#output-list').getByRole('button', { name: 'add' });

async function savedOutputs(editor: Page, id: string) {
    await done(editor);
    return (await exportNode(editor, id)).customOutputs as Record<
        string,
        unknown
    >[];
}

const newOutput = {
    messageType: 'default',
    messageValue: '',
    messageValueType: 'json',
    comparatorPropertyType: 'always',
    comparatorPropertyValue: '',
    comparatorType: 'is',
    comparatorValue: '',
    comparatorValueDataType: 'str',
};

test('an added output saves the defaults', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'trigger-state-empty-lists');
    await addOutput(editor).click();

    expect(
        await savedOutputs(editor, 'trigger-state-empty-lists'),
    ).toStrictEqual([newOutput]);
});

test('a default message hides its value and keeps it', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'trigger-state-wired');
    const row = outputRows(editor).first();
    await messageValue(row).fill('kept');
    await pick(row, 'Message', 'default message');
    await expect(messageValue(row)).toBeHidden();

    expect(
        (await savedOutputs(editor, 'trigger-state-wired'))[0],
    ).toMatchObject({ messageType: 'default', messageValue: 'kept' });
});

test('always takes no property, comparator or value', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'trigger-state-wired');
    const row = outputRows(editor).first();
    await pick(row, 'Send if', 'always');
    await expect(property(row)).toBeDisabled();
    await expect(select(row, 'Comparator')).toBeDisabled();
    await expect(value(row)).toBeHidden();

    expect(
        (await savedOutputs(editor, 'trigger-state-wired'))[0],
    ).toMatchObject({
        comparatorPropertyType: 'always',
        comparatorPropertyValue: '',
        comparatorValue: 'a',
    });
});

test('an output on a state saves the path of the state', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'trigger-state-wired');
    const row = outputRows(editor).first();
    await expect(property(row)).toBeDisabled();

    await pick(row, 'Send if', 'if property');
    await expect(property(row)).toHaveValue('');
    await property(row).fill('attributes.typed');
    await pick(row, 'Send if', 'if previous state');
    await expect(property(row)).toBeDisabled();
    await expect(property(row)).toHaveValue('');

    expect(
        (await savedOutputs(editor, 'trigger-state-wired'))[0],
    ).toMatchObject({
        comparatorPropertyType: 'previous_state',
        comparatorPropertyValue: 'old_state.state',
    });
});

test('output property suggestions are prefixed', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'trigger-state-wired');
    const row = outputRows(editor).first();
    await pick(row, 'Send if', 'if property');
    await seedCommsStores(editor);
    await property(row).fill('friendly');
    await expect(row.getByRole('option')).toHaveText([
        'new_state.attributes.friendly_name',
        'old_state.attributes.friendly_name',
    ]);
});

test('an output offers its value types', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'trigger-state-wired');
    const row = outputRows(editor).first();
    await select(row, 'Message value').click();
    await expect(row.getByRole('option')).toHaveText([
        'string',
        'number',
        'boolean',
        'JSON',
        'expression',
    ]);
    await editor.keyboard.press('Escape');
    await select(row, 'Value').click();
    await expect(row.getByRole('option')).toHaveText([
        'string',
        'number',
        'boolean',
        'regular expression',
        'expression',
        'entity.',
        'prev entity.',
    ]);
});

test('the value types of an output follow its comparator', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'trigger-state-wired');
    const row = outputRows(editor).first();
    await pick(row, 'Comparator', 'in');
    await pick(row, 'Value', 'Home Assistant State Boolean');
    await pick(row, 'Comparator', 'is not');

    expect(
        (await savedOutputs(editor, 'trigger-state-wired'))[0],
    ).toMatchObject({
        comparatorType: 'is_not',
        comparatorValueDataType: 'str',
    });
});

const wiredId = 'trigger-state-wired';
/** The wires of `trigger-state-wired`: allowed, blocked, then per output. */
const allowed = ['trigger-state-custom-outputs'];
const blocked: string[] = [];
const wiresA = ['trigger-state-targets'];
const wiresB = ['trigger-state-custom-outputs'];
const wiresC = ['trigger-state-custom-outputs', 'trigger-state-targets'];

async function expectOutputs(
    editor: Page,
    values: string[],
    wires: string[][],
) {
    const node = await exportNode(editor, wiredId);
    expect(
        (node.customOutputs as { comparatorValue: string }[]).map(
            (o) => o.comparatorValue,
        ),
    ).toStrictEqual(values);
    expect(node.outputs).toBe(wires.length + 2);
    expect(
        (node.wires as string[][]).map((ids) => [...ids].sort()),
    ).toStrictEqual([allowed, blocked, ...wires]);
}

const handle = (row: Locator) =>
    row.getByRole('button', { name: 'Drag to reorder' });
const remove = (row: Locator) => row.getByRole('button', { name: 'Remove' });

test('wires follow an output dragged to another place', async ({ editor }) => {
    await receiveData(editor);
    // Sortable needs both ends of the drag on screen
    await editor.setViewportSize({ width: 1280, height: 1400 });
    await openNode(editor, wiredId);
    const rows = outputRows(editor);
    await handle(rows.first()).scrollIntoViewIfNeeded();
    await handle(rows.last()).hover();
    await editor.mouse.down();
    // one row at a time: Sortable ignores a row while it animates
    for (const row of [rows.nth(1), rows.nth(0)]) {
        await row.hover({ position: { x: 10, y: 5 } });
        await editor.waitForTimeout(250);
    }
    await editor.mouse.up();
    await done(editor);

    await expectOutputs(editor, ['c', 'a', 'b'], [wiresC, wiresA, wiresB]);
});

test('wires follow an output moved with the keyboard', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, wiredId);
    const rows = outputRows(editor);
    await handle(rows.first()).press('Alt+ArrowDown');
    await handle(rows.last()).press('Alt+ArrowUp');
    await done(editor);

    await expectOutputs(editor, ['b', 'c', 'a'], [wiresB, wiresC, wiresA]);
});

test('a removed output takes its wires with it', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, wiredId);
    await remove(outputRows(editor).nth(1)).click();
    await done(editor);

    await expectOutputs(editor, ['a', 'c'], [wiresA, wiresC]);
});

test('an added output has no wires', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, wiredId);
    await addOutput(editor).click();
    await done(editor);

    await expectOutputs(
        editor,
        ['a', 'b', 'c', ''],
        [wiresA, wiresB, wiresC, []],
    );
});

test('wires stay right after several changes, and undo', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, wiredId);
    const rows = outputRows(editor);
    await remove(rows.first()).click();
    await addOutput(editor).click();
    // a row added and removed again leaves nothing behind
    await addOutput(editor).click();
    await remove(rows.last()).click();
    await handle(rows.nth(1)).press('Alt+ArrowUp');
    await done(editor);
    await expectOutputs(editor, ['c', 'b', ''], [wiresC, wiresB, []]);

    await editor.evaluate(() =>
        (window as any).RED.actions.invoke('core:undo'),
    );
    await expectOutputs(editor, ['a', 'b', 'c'], [wiresA, wiresB, wiresC]);
});

test('a port label follows its output', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, wiredId);
    await editor
        .locator('#red-ui-tab-editor-tab-appearance-link-button')
        .click();
    await editor
        .locator('#red-ui-editor-node-label-form-output-2')
        .fill('first');
    // a Node-RED notification can lie over the tab
    await editor
        .locator('#red-ui-tab-editor-tab-properties-link-button')
        .dispatchEvent('click');
    await handle(outputRows(editor).first()).press('Alt+ArrowDown');
    await done(editor);

    expect((await exportNode(editor, wiredId)).outputLabels).toStrictEqual([
        '',
        '',
        '',
        'first',
        '',
    ]);
});

test('the outputs list ends where the Node-RED rows do', async ({ editor }) => {
    await expectFullWidth(editor, wiredId, '#output-list', [
        '#node-input-name',
    ]);
});

test('wires stay right when the outputs are edited again', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, wiredId);
    await addOutput(editor).click();
    await done(editor);

    await openNode(editor, wiredId);
    await handle(outputRows(editor).last()).press('Alt+ArrowUp');
    await remove(outputRows(editor).first()).click();
    await done(editor);

    await expectOutputs(editor, ['b', '', 'c'], [wiresB, [], wiresC]);
});
