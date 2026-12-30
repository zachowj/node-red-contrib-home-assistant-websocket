import { expect, type Page } from '@playwright/test';

import {
    done,
    exportNode,
    openNode,
    pickOption,
    receiveData,
    seedCommsStores,
    test,
} from './helpers/editor';

/** Sets stored properties of a node before its tray opens. */
const setStored = (editor: Page, id: string, props: Record<string, string>) =>
    editor.evaluate(
        ({ id, props }) => {
            Object.assign(RED.nodes.node(id), props);
        },
        { id, props },
    );

test('events-all: saves a trimmed event type', async ({ editor }) => {
    await receiveData(editor);
    const id = 'events-all-filtered';
    await openNode(editor, id);
    await editor.locator('#node-input-eventType input').fill('  my_event  ');
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        eventType: 'my_event',
    });
});

test('events-all: trims a stored event type on save', async ({ editor }) => {
    await receiveData(editor);
    const id = 'events-all-filtered';
    await setStored(editor, id, { eventType: ' stored ' });
    await openNode(editor, id);
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        eventType: 'stored',
    });
});

test('time: property suggestions follow a change of entity', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'time-default');
    await editor.locator('#node-input-entityId .field').click();
    await editor
        .locator('#node-input-entityId .search input')
        .fill('Front door');
    await editor
        .locator('#node-input-entityId [role="option"]')
        .filter({ hasText: 'binary_sensor.front_door' })
        .first()
        .click();

    await expect(editor.locator('#node-input-property')).toHaveJSProperty(
        'entityId',
        'binary_sensor.front_door',
    );
});

// The Appearance tab builds its input label rows from the hidden inputs field,
// so the field has to follow the mode before Done
for (const [id, withInput, without] of [
    ['number-default', 'set', 'listen for changes'],
    ['select-default', 'set', 'listen for changes'],
    ['text-default', 'set', 'listen for changes'],
    ['time-entity-default', 'set', 'listen for changes'],
    ['sensor-default', 'set', 'listen for changes'],
    ['binary-sensor-default', 'set', 'listen for changes'],
    ['sentence-list', 'response', 'trigger'],
] as const) {
    test(`${id}: the input labels follow the mode before Done`, async ({
        editor,
    }) => {
        await receiveData(editor);
        await openNode(editor, id);
        // a Node-RED notification can lie over the tabs
        const showTab = (name: string) =>
            editor
                .locator(`#red-ui-tab-editor-tab-${name}-link-button`)
                .dispatchEvent('click');
        const inputLabel = editor.locator(
            '#red-ui-editor-node-label-form-input-0',
        );

        for (const [mode, rows] of [
            [withInput, 1],
            [without, 0],
            [withInput, 1],
        ] as const) {
            await showTab('properties');
            await pickOption(editor, '#node-input-mode', mode);
            await showTab('appearance');
            await expect(inputLabel).toHaveCount(rows);
        }
    });
}
