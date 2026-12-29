import type { NRTypedInput } from '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';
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

const textbox = (page: Page, name: string) =>
    page.getByRole('textbox', { name, exact: true });

/** The rows Node-RED draws itself end where the lib rows do. */
for (const [id, libRow, controls] of [
    [
        'api-default',
        '#node-input-data .typed-input-container',
        ['#node-input-name', '#node-input-protocol'],
    ],
    [
        'events-all-default',
        '#node-input-eventData .typed-input-container',
        ['#node-input-name', '#node-input-eventType'],
    ],
    [
        'fire-event-default',
        '#node-input-data .typed-input-container',
        ['#node-input-name', '#node-input-event'],
    ],
    [
        'render-template-default',
        '#node-input-resultsLocation .typed-input-container',
        ['#node-input-name'],
    ],
] as const) {
    test(`${id}: uses the full width of the tray`, async ({ editor }) => {
        await expectFullWidth(editor, id, libRow, controls);
    });
}

test('events: all: the all events alert wraps instead of widening the tray', async ({
    editor,
}) => {
    await openNode(editor, 'events-all-default');
    await expect(editor.locator('#eventAlert')).toBeVisible();
    // the narrowest a tray opens
    await expect
        .poll(async () => (await box(editor, '.red-ui-tray')).width)
        .toBe(500);
});

test('api: saves the typed data and an added output', async ({ editor }) => {
    await receiveData(editor);
    const id = 'api-default';
    await openNode(editor, id);
    await textbox(editor, 'Data').fill('{"type":"ping"}');
    const outputs = editor.locator('ha-ws-output-properties');
    await outputs.getByRole('button', { name: 'Add' }).click();
    await outputs.getByRole('combobox', { name: 'Property' }).last().fill('x');
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        data: '{"type":"ping"}',
        dataType: 'jsonata',
        outputProperties: [
            { property: 'payload', valueType: 'results' },
            {
                property: 'x',
                propertyType: 'msg',
                value: '',
                valueType: 'str',
            },
        ],
    });
});

test('api: names the data row after what the request sends', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'api-http-get');
    await expect(textbox(editor, 'Parameters')).toBeVisible();

    await pickOption(editor, '#node-input-method', 'POST');
    await expect(textbox(editor, 'Data')).toBeVisible();

    await pickOption(editor, '#node-input-method', 'DELETE');
    await expect(textbox(editor, 'Parameters')).toBeVisible();

    await pickOption(editor, '#node-input-protocol', 'WebSocket');
    await expect(textbox(editor, 'Data')).toBeVisible();
    await expectAligned(editor, ['#node-input-data .typed-input-container']);
});

test('events-all: saves the event data filter', async ({ editor }) => {
    await receiveData(editor);
    const id = 'events-all-default';
    await openNode(editor, id);
    await textbox(editor, 'Event data').fill('{"a":1}');
    await expectAligned(editor, [
        '#node-input-eventData .typed-input-container',
    ]);
    await done(editor);

    expect((await exportNode(editor, id)).eventData).toBe('{"a":1}');
});

test('fire-event: saves the typed data', async ({ editor }) => {
    await receiveData(editor);
    const id = 'fire-event-default';
    await openNode(editor, id);
    await textbox(editor, 'Data').fill('$random()');
    await expectAligned(editor, ['#node-input-data .typed-input-container']);
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        data: '$random()',
        dataType: 'jsonata',
    });
});

test('render-template: saves the locations', async ({ editor }) => {
    await receiveData(editor);
    const id = 'render-template-default';
    await openNode(editor, id);
    await editor
        .getByRole('combobox', { name: 'Results', exact: true })
        .fill('rendered');
    await done(editor);

    expect(await exportNode(editor, id)).toMatchObject({
        resultsLocation: 'rendered',
        resultsLocationType: 'msg',
        templateLocationType: 'none',
    });
});

test('render-template: fits the template editor in the tray', async ({
    editor,
}) => {
    await seedCommsStores(editor);
    await openNode(editor, 'render-template-default');
    await expectAligned(editor, [
        '#node-input-templateLocation .typed-input-container',
        '#node-input-resultsLocation .typed-input-container',
    ]);
    // the editor is sized from the other rows' heights, so nothing overflows
    await expect
        .poll(() =>
            editor
                .locator('#dialog-form')
                .evaluate(
                    (form) => form.scrollHeight - Math.ceil(form.clientHeight),
                ),
        )
        .toBeLessThanOrEqual(1);
    expect(
        (await box(editor, '#node-input-template-editor')).height,
    ).toBeGreaterThanOrEqual(150);
});

test('events-all: says why the JSON is invalid only when asked', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'events-all-default');
    await textbox(editor, 'Event data').fill('{');
    await textbox(editor, 'Event data').blur();
    const message = editor.locator('#node-input-eventData .error-tooltip');
    await expect(message).toBeHidden();

    await editor.locator('#node-input-eventData').hover();
    await expect(message).toBeVisible();
});

const validates = (page: Page, selector: string) =>
    page
        .locator(selector)
        .evaluate((el) => (el as HTMLElement & NRTypedInput).validate());

for (const [id, field] of [
    ['events-all-default', '#node-input-eventData'],
    ['fire-event-empty-values', '#node-input-data'],
] as const) {
    test(`${id}: accepts blank data`, async ({ editor }) => {
        await openNode(editor, id);
        expect(await validates(editor, field)).toBe(true);
    });
}

test('api: accepts blank JSON data for HTTP only', async ({ editor }) => {
    await receiveData(editor);
    await openNode(editor, 'api-default');
    await editor
        .locator('#node-input-data')
        .evaluate((el) => ((el as HTMLElement & NRTypedInput).type = 'json'));
    expect(await validates(editor, '#node-input-data')).toBe(false);
    await pickOption(editor, '#node-input-protocol', 'HTTP');
    expect(await validates(editor, '#node-input-data')).toBe(true);
});

test('api: shows the method, path and response type for HTTP only', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'api-http-get');
    const rows = [
        '#node-input-method',
        '#node-input-path',
        '#node-input-responseType',
    ].map((selector) => editor.locator(selector));
    for (const row of rows) await expect(row).toBeVisible();

    await pickOption(editor, '#node-input-protocol', 'WebSocket');
    for (const row of rows) await expect(row).toBeHidden();
});

test('events-all: warns while there is no event type, and trims it', async ({
    editor,
}) => {
    await receiveData(editor);
    await openNode(editor, 'events-all-filtered');
    const alert = editor.locator('#eventAlert');
    const type = editor.locator('#node-input-eventType input');
    await expect(alert).toBeHidden();

    // as the user types, before the field reports a change
    await type.fill('');
    await expect(alert).toBeVisible();
    await type.fill('  call_service  ');
    await expect(alert).toBeHidden();
    await expect(type).toHaveValue('call_service');
});
