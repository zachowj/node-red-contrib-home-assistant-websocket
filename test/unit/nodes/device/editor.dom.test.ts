// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../../src/editor/ha', () => ({
    default: { setup: vi.fn(), betaWarning: () => '', labelStyle: vi.fn() },
    NodeCategory: { HomeAssistant: 'home_assistant' },
    NodeColor: { Beta: '#77DD77' },
}));
vi.mock('../../../../src/editor/exposenode', () => ({ init: vi.fn() }));
vi.mock('../../../../src/editor/socialbar', () => ({
    insertSocialBar: vi.fn(),
}));
vi.mock('../../../../src/editor/components/output-properties', () => ({
    validate: vi.fn(),
}));
vi.mock('../../../../src/nodes/entity-config/editor/helpers', () => ({
    saveEntityType: vi.fn(),
}));

const SERVER_ID = 'server1';
const DEVICE_ID = 'device1';

const triggers = [
    {
        device_id: DEVICE_ID,
        domain: 'zha',
        platform: 'device',
        type: 'remote_button_short_press',
        subtype: 'turn_on',
    },
    {
        device_id: DEVICE_ID,
        domain: 'zha',
        platform: 'device',
        type: 'remote_button_long_press',
        subtype: 'turn_off',
    },
];
const savedEvent = triggers[1];
const capabilityFields = [{ name: 'for', type: 'positive_time_period_dict' }];
const savedCapabilities = [
    {
        name: 'for',
        type: 'positive_time_period_dict',
        value: 5,
        unit: 'minutes',
    },
];

type Handler = (params: URLSearchParams) => JQuery.Promise<unknown>;

let handlers: Record<string, Handler>;
let deferredTranslations: JQuery.Deferred<unknown>;

function resolved(data: unknown): Handler {
    return () => jQuery.Deferred().resolve(data).promise();
}

function rejected(): Handler {
    return () => jQuery.Deferred().reject({ status: 500 }).promise();
}

function deviceHtml() {
    return `
        <div id="dialog-form">
            <input type="text" id="node-input-name" />
            <div class="form-row"><input type="text" id="node-input-server" /></div>
            <select id="node-input-deviceType">
                <option value="trigger">trigger</option>
                <option value="action">action</option>
            </select>
            <ha-ws-device-selector id="ha-device"></ha-ws-device-selector>
            <div class="form-row">
                <label for="event">trigger</label>
                <select id="event" disabled></select>
            </div>
            <input type="text" id="node-input-exposeAsEntityConfig" />
            <ha-ws-output-properties id="device-outputs"></ha-ws-output-properties>
        </div>`;
}

function savedNode() {
    return {
        id: 'node1',
        type: 'ha-device',
        name: '',
        server: SERVER_ID,
        deviceType: 'trigger',
        device: DEVICE_ID,
        event: savedEvent,
        capabilities: savedCapabilities,
        outputProperties: [],
    } as Record<string, any>;
}

async function flush() {
    for (let i = 0; i < 10; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

// Mimics Node-RED's edit dialog: it calls oneditprepare without awaiting it,
// then fires `change` on every default input.
async function openEditDialog(node: Record<string, any>) {
    const { default: DeviceEditor } =
        await import('../../../../src/nodes/device/editor');
    document.body.innerHTML = deviceHtml();
    jQuery('#node-input-server').val(node.server);
    jQuery('#node-input-deviceType').val(node.deviceType);
    jQuery('#node-input-name').val(node.name);
    DeviceEditor.oneditprepare?.call(node as any);
    for (const key of Object.keys(DeviceEditor.defaults)) {
        jQuery(`#node-input-${key}`).trigger('change');
    }
    return DeviceEditor;
}

function selectedEventIndex() {
    return jQuery('#event').val();
}

describe('device editor', () => {
    beforeEach(() => {
        deferredTranslations = jQuery.Deferred();
        handlers = {
            translations: () => deferredTranslations.promise(),
            icons: resolved({}),
            deviceTriggers: resolved({ success: true, data: triggers }),
            deviceTriggerCapabilities: resolved({
                success: true,
                data: capabilityFields,
            }),
        };
        Object.assign(jQuery, {
            getJSON: (url: string) => {
                const [path, query = ''] = url.split('?');
                const type = path.split('/')[1];
                const handler = handlers[type];
                if (!handler) throw new Error(`Unexpected request: ${url}`);
                return handler(new URLSearchParams(query));
            },
        });
        Object.assign(globalThis, {
            $: jQuery,
            RED: {
                _: (id: string) => id,
                i18n: { lang: () => 'en' },
                notify: vi.fn(),
                settings: { get: (_key: string, def: unknown) => def },
                nodes: {
                    eachConfig: vi.fn(),
                    node: vi.fn(),
                },
            },
        });
    });

    afterEach(() => {
        document.body.innerHTML = '';
    });

    describe('opening an existing node', () => {
        it('restores the saved event and extra fields when translations are slow', async () => {
            await openEditDialog(savedNode());
            await flush();

            deferredTranslations.resolve({});
            await flush();

            expect(jQuery('#event').prop('disabled')).toBe(false);
            expect(selectedEventIndex()).toBe('1');
            expect(jQuery('#deviceExtra-for').val()).toBe('5');
            expect(jQuery('#deviceExtra-forUnits').val()).toBe('minutes');
        });

        it('restores the saved event and extra fields when translations fail', async () => {
            handlers.translations = rejected();

            await openEditDialog(savedNode());
            await flush();

            expect(selectedEventIndex()).toBe('1');
            expect(jQuery('#deviceExtra-for').val()).toBe('5');
        });

        it('keeps the restored selection when the server select fires change again', async () => {
            deferredTranslations.resolve({});
            await openEditDialog(savedNode());
            await flush();

            // haServer.init attaches its server change listener after 500ms
            await new Promise((resolve) => setTimeout(resolve, 600));
            jQuery('#node-input-server').trigger('change');
            await flush();

            expect(selectedEventIndex()).toBe('1');
            expect(jQuery('#deviceExtra-for').val()).toBe('5');
        });
    });

    describe('clicking Done', () => {
        it.each([
            ['events are still loading', () => jQuery.Deferred().promise()],
            ['loading events failed', rejected()],
        ])('keeps the stored config when %s', async (_, deviceTriggers) => {
            deferredTranslations.resolve({});
            handlers.deviceTriggers = deviceTriggers;
            const node = savedNode();

            const editor = await openEditDialog(node);
            await flush();
            editor.oneditsave?.call(node as any);

            expect(node.device).toBe(DEVICE_ID);
            expect(node.event).toEqual(savedEvent);
            expect(node.capabilities).toEqual(savedCapabilities);
        });

        it('saves the selected event and extra field values once loaded', async () => {
            deferredTranslations.resolve({});
            const node = savedNode();

            const editor = await openEditDialog(node);
            // translations, icons, the event list and its extra fields all
            // load first, so wait for them rather than a fixed number of ticks
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );
            jQuery('#deviceExtra-for').val('10');
            jQuery('#deviceExtra-forUnits').val('seconds');
            editor.oneditsave?.call(node as any);

            expect(node.event).toEqual(savedEvent);
            expect(node.capabilities).toEqual([
                {
                    name: 'for',
                    type: 'positive_time_period_dict',
                    value: 10,
                    unit: 'seconds',
                },
            ]);
        });
    });

    describe('after the dialog has loaded', () => {
        it('shows only the latest event extra fields when the event changes while fields are loading', async () => {
            deferredTranslations.resolve({});
            await openEditDialog(savedNode());
            await flush();

            const pending: JQuery.Deferred<unknown>[] = [];
            handlers.deviceTriggerCapabilities = () => {
                const d = jQuery.Deferred();
                pending.push(d);
                return d.promise();
            };
            jQuery('#event').val('0').trigger('change');
            jQuery('#event').val('1').trigger('change');
            pending[1].resolve({ success: true, data: capabilityFields });
            pending[0].resolve({
                success: true,
                data: [{ name: 'stale', type: 'string' }],
            });
            await flush();

            expect(jQuery('.deviceExtra')).toHaveLength(1);
            expect(jQuery('#deviceExtra-for')).toHaveLength(1);
        });

        it('reloads the event list when the type changes', async () => {
            deferredTranslations.resolve({});
            const actions = [
                { device_id: DEVICE_ID, domain: 'zha', type: 'toggle' },
            ];
            handlers.deviceActions = resolved({ success: true, data: actions });
            handlers.deviceActionCapabilities = resolved({
                success: true,
                data: [],
            });
            await openEditDialog(savedNode());
            await flush();

            jQuery('#node-input-deviceType').val('action').trigger('change');
            await flush();

            expect(jQuery('#event option')).toHaveLength(1);
            expect(jQuery('#event option').text()).toBe('toggle');
            expect(jQuery('.deviceExtra')).toHaveLength(0);
        });
    });

    describe('selector-based extra fields', () => {
        const knxFields = [
            {
                name: 'destination',
                optional: true,
                selector: {
                    select: {
                        options: [
                            { value: '1/1/1', label: 'Living Room' },
                            { value: '1/1/2', label: 'Kitchen' },
                            { value: '1/1/3', label: 'Hall' },
                        ],
                        multiple: true,
                        custom_value: true,
                        mode: 'dropdown',
                    },
                },
            },
            ...[
                'group_value_write',
                'group_value_response',
                'group_value_read',
                'incoming',
                'outgoing',
            ].map((name) => ({
                name,
                optional: true,
                default: true,
                selector: { boolean: {} },
            })),
        ];

        function newTriggerNode() {
            return {
                id: 'node-knx',
                type: 'ha-device',
                name: '',
                server: SERVER_ID,
                deviceType: 'trigger',
                device: DEVICE_ID,
                event: savedEvent,
                capabilities: [],
                outputProperties: [],
            } as Record<string, any>;
        }

        it('renders KNX telegram trigger fields with one multi-select, five checked checkboxes, and no error rows', async () => {
            deferredTranslations.resolve({});
            handlers.deviceTriggerCapabilities = resolved({
                success: true,
                data: knxFields,
            });

            await openEditDialog(newTriggerNode());
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );

            expect(jQuery('.deviceExtra .error')).toHaveLength(0);
            expect(
                jQuery('select#deviceExtra-destination[multiple]'),
            ).toHaveLength(1);
            const checkboxes = jQuery('.deviceExtra input[type="checkbox"]');
            expect(checkboxes).toHaveLength(5);
            checkboxes.each((_, el) => {
                expect(jQuery(el).is(':checked')).toBe(true);
            });
        });

        it('saves and restores selected group addresses, custom values, and unchecked booleans', async () => {
            deferredTranslations.resolve({});
            handlers.deviceTriggerCapabilities = resolved({
                success: true,
                data: knxFields,
            });
            const node = newTriggerNode();

            const editor = await openEditDialog(node);
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );

            jQuery('#deviceExtra-destination').val(['1/1/1', '1/1/2']);
            jQuery('#deviceExtra-incoming').prop('checked', false);
            editor.oneditsave?.call(node as any);

            expect(node.capabilities).toEqual([
                {
                    name: 'destination',
                    type: 'select',
                    value: ['1/1/1', '1/1/2'],
                },
                { name: 'group_value_write', type: 'boolean', value: true },
                { name: 'group_value_response', type: 'boolean', value: true },
                { name: 'group_value_read', type: 'boolean', value: true },
                { name: 'incoming', type: 'boolean', value: false },
                { name: 'outgoing', type: 'boolean', value: true },
            ]);

            await openEditDialog(node);
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );

            expect(jQuery('#deviceExtra-destination').val()).toEqual([
                '1/1/1',
                '1/1/2',
            ]);
            expect(jQuery('#deviceExtra-incoming').is(':checked')).toBe(false);
            expect(jQuery('#deviceExtra-outgoing').is(':checked')).toBe(true);

            // custom_value: true lets the user add an unlisted group address
            const $custom = jQuery('#deviceExtra-destination')
                .closest('.deviceExtra')
                .find('input[type="text"]');
            $custom.val('2/3/4');
            jQuery('#deviceExtra-destination')
                .closest('.deviceExtra')
                .find('button')
                .trigger('click');
            editor.oneditsave?.call(node as any);
            expect(node.capabilities[0].value).toEqual([
                '1/1/1',
                '1/1/2',
                '2/3/4',
            ]);

            await openEditDialog(node);
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );
            expect(jQuery('#deviceExtra-destination').val()).toEqual([
                '1/1/1',
                '1/1/2',
                '2/3/4',
            ]);
        });

        it('round-trips number, text, duration, and single-value select selectors', async () => {
            deferredTranslations.resolve({});
            handlers.deviceTriggerCapabilities = resolved({
                success: true,
                data: [
                    {
                        name: 'level',
                        optional: true,
                        selector: { number: { min: 0, max: 100, step: 5 } },
                    },
                    { name: 'label', optional: true, selector: { text: {} } },
                    {
                        name: 'hold',
                        optional: true,
                        selector: { duration: {} },
                    },
                    {
                        name: 'mode',
                        optional: true,
                        selector: { select: { options: ['fast', 'slow'] } },
                    },
                    {
                        name: 'custom_mode',
                        optional: true,
                        selector: {
                            select: {
                                options: [{ value: 'a', label: 'Alpha' }],
                                custom_value: true,
                            },
                        },
                    },
                ],
            });
            const node = newTriggerNode();

            const editor = await openEditDialog(node);
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );

            // Empty optional fields are omitted
            editor.oneditsave?.call(node as any);
            expect(node.capabilities).toEqual([]);

            const $num = jQuery('#deviceExtra-level');
            expect($num.attr('min')).toBe('0');
            expect($num.attr('max')).toBe('100');
            expect($num.attr('step')).toBe('5');

            $num.val('25');
            jQuery('#deviceExtra-label').val('hello');
            jQuery('#deviceExtra-hold-hours').val('1');
            jQuery('#deviceExtra-hold-minutes').val('2');
            jQuery('#deviceExtra-hold-seconds').val('30');
            jQuery('#deviceExtra-mode').val('slow');
            jQuery('#deviceExtra-custom_mode').val('custom_val');
            editor.oneditsave?.call(node as any);

            expect(node.capabilities).toEqual([
                { name: 'level', type: 'number', value: 25 },
                { name: 'label', type: 'text', value: 'hello' },
                {
                    name: 'hold',
                    type: 'duration',
                    value: { hours: 1, minutes: 2, seconds: 30 },
                },
                { name: 'mode', type: 'select', value: 'slow' },
                { name: 'custom_mode', type: 'select', value: 'custom_val' },
            ]);

            await openEditDialog(node);
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );

            expect(jQuery('#deviceExtra-level').val()).toBe('25');
            expect(jQuery('#deviceExtra-label').val()).toBe('hello');
            expect(jQuery('#deviceExtra-hold-hours').val()).toBe('1');
            expect(jQuery('#deviceExtra-hold-minutes').val()).toBe('2');
            expect(jQuery('#deviceExtra-hold-seconds').val()).toBe('30');
            expect(jQuery('#deviceExtra-mode').val()).toBe('slow');
            expect(jQuery('#deviceExtra-custom_mode').val()).toBe('custom_val');
        });

        it('shows an error row naming the selector type for unsupported selectors', async () => {
            deferredTranslations.resolve({});
            (globalThis as any).RED._ = (
                id: string,
                args?: Record<string, string>,
            ) => (args?.type ? `${id}:${args.type}` : id);
            handlers.deviceTriggerCapabilities = resolved({
                success: true,
                data: [
                    { name: 'area_id', optional: true, selector: { area: {} } },
                ],
            });

            await openEditDialog(newTriggerNode());
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );

            const $row = jQuery('.deviceExtra');
            expect($row.find('.error')).toHaveLength(1);
            expect($row.text()).toContain('selector: area');
            expect($row.text()).not.toContain('undefined');
            const href = $row.find('a').attr('href') ?? '';
            expect(href).toContain('selector: area');
            expect(href).not.toContain('undefined');
        });

        it('validates selector and legacy capability shapes', async () => {
            const { default: DeviceEditor } =
                await import('../../../../src/nodes/device/editor');
            const validate = DeviceEditor.defaults.capabilities.validate as (
                v: unknown,
            ) => boolean;

            expect(
                validate([
                    { name: 'destination', type: 'select', value: ['1/1/1'] },
                    { name: 'incoming', type: 'boolean', value: false },
                    { name: 'level', type: 'number', value: 0 },
                    { name: 'label', type: 'text', value: 'hi' },
                    { name: 'hold', type: 'duration', value: { minutes: 5 } },
                    {
                        name: 'for',
                        type: 'positive_time_period_dict',
                        value: 5,
                    },
                ]),
            ).toBe(true);
            expect(
                validate([{ name: 'level', type: 'number', value: 'bad' }]),
            ).toBe(false);
            expect(
                validate([
                    { name: 'hold', type: 'duration', value: { minutes: -1 } },
                ]),
            ).toBe(false);
        });

        it('continues to render and save legacy type-based fields', async () => {
            deferredTranslations.resolve({});
            handlers.deviceTriggerCapabilities = resolved({
                success: true,
                data: [
                    { name: 'flag', type: 'boolean' },
                    { name: 'above', type: 'float' },
                    {
                        name: 'mode',
                        type: 'select',
                        options: [
                            ['a', 'A'],
                            ['b', 'B'],
                        ],
                    },
                    { name: 'note', type: 'string' },
                ],
            });
            const node = newTriggerNode();
            node.capabilities = [
                { name: 'flag', type: 'boolean', value: true },
                { name: 'above', type: 'float', value: 12.5 },
                { name: 'mode', type: 'select', value: 'b' },
                { name: 'note', type: 'string', value: 'ok' },
            ];

            const editor = await openEditDialog(node);
            await vi.waitFor(() =>
                expect(jQuery('#event').data('ready')).toBe(true),
            );

            expect(jQuery('#deviceExtra-flag').is(':checked')).toBe(true);
            expect(jQuery('#deviceExtra-above').val()).toBe('12.5');
            expect(jQuery('#deviceExtra-mode').val()).toBe('b');
            expect(jQuery('#deviceExtra-note').val()).toBe('ok');

            editor.oneditsave?.call(node as any);
            expect(node.capabilities).toEqual([
                { name: 'flag', type: 'boolean', value: true },
                { name: 'above', type: 'float', value: 12.5 },
                { name: 'mode', type: 'select', value: 'b' },
                { name: 'note', type: 'string', value: 'ok' },
            ]);
        });
    });
});
