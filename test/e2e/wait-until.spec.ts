import { expect } from '@playwright/test';

import {
    done,
    exportNode,
    openNode,
    seedCommsStores,
    test,
} from './helpers/editor';

test('saves condition, timeout and output edits', async ({ editor }) => {
    await seedCommsStores(editor);
    await openNode(editor, 'wait-until-empty-values');

    const conditions = editor.locator('#wait-until-conditions');
    await conditions.getByRole('button', { name: '+ Add Condition' }).click();
    await conditions
        .getByRole('menuitem', { name: 'Triggering entity' })
        .click();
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
        conditions: {
            condition: 'and',
            conditions: [
                {
                    condition: 'trigger_entity',
                    property: 'state',
                    operator: 'is',
                },
            ],
        },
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
