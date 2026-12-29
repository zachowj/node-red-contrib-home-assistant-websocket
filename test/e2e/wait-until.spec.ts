import { expect } from '@playwright/test';

import {
    done,
    exportNode,
    openNode,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

test('changing the comparator keeps the stored value and type', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'wait-until-unknown-types');
    await editor.locator('#node-input-comparator').selectOption('lt');
    await done(editor);

    expect(await exportNode(editor, 'wait-until-unknown-types')).toMatchObject({
        comparator: 'lt',
        value: 'kept',
        valueType: 'mystery',
    });
});

test('saves typed, timeout and output edits', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'wait-until-empty-values');

    const property = editor
        .locator('#node-input-property')
        .getByRole('combobox');
    await property.fill('state');
    await property.press('Tab');
    await editor.locator('#node-input-comparator').selectOption('gte');
    await editor.locator('#node-input-value input').fill('21');
    await editor.locator('#node-input-timeout input').fill('5');
    await editor.locator('#node-input-timeoutUnits').selectOption('minutes');

    const outputs = editor.locator('ha-ws-output-properties');
    await outputs.getByRole('button', { name: 'Add' }).click();
    await outputs
        .getByRole('combobox', { name: 'Property' })
        .last()
        .fill('elapsed');

    await done(editor);

    expect(await exportNode(editor, 'wait-until-empty-values')).toMatchObject({
        entities: {
            entity: [],
            substring: [],
            regex: [],
        },
        property: 'state',
        comparator: 'gte',
        value: '21',
        valueType: 'num',
        timeout: '5',
        timeoutType: 'num',
        timeoutUnits: 'minutes',
        outputs: 2,
        outputProperties: [
            {
                property: 'elapsed',
                propertyType: 'msg',
                value: '',
                valueType: 'str',
            },
        ],
    });
});

test('a comparator that cannot use the value type takes its own', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'wait-until-default');
    await editor.locator('#node-input-comparator').selectOption('jsonata');
    await done(editor);

    expect(await exportNode(editor, 'wait-until-default')).toMatchObject({
        comparator: 'jsonata',
        value: '20',
        valueType: 'jsonata',
    });
});
