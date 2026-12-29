// @vitest-environment jsdom
import type { NRSelectField } from '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import type { HaDeviceFields } from '@ha-websocket/editor-components/components/HaDeviceFields/HaDeviceFields';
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
            <ha-ws-select-field id="node-input-deviceType">
                <option value="trigger">trigger</option>
                <option value="action">action</option>
            </ha-ws-select-field>
            <ha-ws-device-selector id="ha-device"></ha-ws-device-selector>
            <ha-ws-select-field id="event" disabled></ha-ws-select-field>
            <ha-ws-device-fields id="ha-device-fields"></ha-ws-device-fields>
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

// `RED._` here gives back the key, with the package's namespace
const key = (id: string) =>
    `node-red-contrib-home-assistant-websocket/all:${id}`;

const eventSelect = () => document.getElementById('event') as NRSelectField;

const eventOptions = () => [...eventSelect().querySelectorAll('option')];

const selectedText = () =>
    eventOptions().find((option) => option.value === eventSelect().value)?.text;

const extraFields = () =>
    document.getElementById('ha-device-fields') as HaDeviceFields;

/** Picks an event as the user does. */
function selectEvent(index: string) {
    eventSelect().value = index;
    eventSelect().dispatchEvent(new Event('change'));
}

/** Types in the text box of an extra field. */
async function typeInField(name: string, text: string) {
    await extraFields().updateComplete;
    const input = extraFields().shadowRoot!.querySelector<HTMLInputElement>(
        `[data-field="${name}"] input`,
    )!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
}

// translations, icons, the event list and its extra fields all load first, so
// wait for them rather than a fixed number of ticks
async function loaded() {
    await vi.waitFor(() => expect(extraFields().fields).not.toHaveLength(0));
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
            ajax: ({ url: path, data }: { url: string; data?: object }) => {
                const query = jQuery.param(data ?? {});
                const type = path.split('/')[1];
                const handler = handlers[type];
                if (!handler) throw new Error(`Unexpected request: ${path}`);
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
        it.each([
            ['slow', () => deferredTranslations.promise()],
            ['failing', rejected()],
        ])(
            'restores the saved event and extra fields when translations are %s',
            async (_, translations) => {
                handlers.translations = translations;

                await openEditDialog(savedNode());
                await flush();
                deferredTranslations.resolve({});
                await loaded();

                expect(eventSelect().disabled).toBe(false);
                expect(eventSelect().value).toBe('1');
                expect(extraFields().value).toEqual(savedCapabilities);
            },
        );

        it('keeps the restored selection when the server select fires change again', async () => {
            deferredTranslations.resolve({});
            await openEditDialog(savedNode());
            await loaded();

            // haServer.init attaches its server change listener after 500ms
            await new Promise((resolve) => setTimeout(resolve, 600));
            jQuery('#node-input-server').trigger('change');
            await flush();

            expect(eventSelect().value).toBe('1');
            expect(extraFields().value).toEqual(savedCapabilities);
        });

        it('gives the extra fields their translated labels', async () => {
            deferredTranslations.resolve({});
            await openEditDialog(savedNode());
            await loaded();

            const { labels } = extraFields();
            expect(labels.hours).toBe(key('editor-components.common.hours'));
            expect(labels.minutes).toBe(
                key('editor-components.common.minutes'),
            );
            expect(labels.seconds).toBe(
                key('editor-components.common.seconds'),
            );
            expect(labels.report).toBe(key('ha-device.error.report'));
            expect(labels.unknownType('x')).toBe(
                key('ha-device.error.unknown_field_type'),
            );
        });

        it('shows the translated event names and the icon of the domain', async () => {
            handlers.icons = resolved({ zha: { _: { default: 'M0 0h1v1z' } } });
            deferredTranslations.resolve({
                'component.zha.device_automation.trigger_type.remote_button_long_press':
                    'Held "{subtype}"',
            });

            await openEditDialog(savedNode());
            await loaded();

            expect(selectedText()).toBe('Held "turn_off"');
            expect(
                document.querySelector<HTMLOptionElement>('#event option')
                    ?.dataset.icon,
            ).toContain('d="M0 0h1v1z"');
        });
    });

    describe('clicking Done', () => {
        const never = () => jQuery.Deferred().promise();

        it.each([
            ['events are still loading', 'deviceTriggers', never],
            ['loading events failed', 'deviceTriggers', rejected()],
            [
                'capabilities are still loading',
                'deviceTriggerCapabilities',
                never,
            ],
            [
                'loading capabilities failed',
                'deviceTriggerCapabilities',
                rejected(),
            ],
            [
                'Home Assistant refused the capabilities',
                'deviceTriggerCapabilities',
                resolved({ success: false, message: 'no' }),
            ],
        ])('keeps the stored config when %s', async (_, endpoint, handler) => {
            deferredTranslations.resolve({});
            handlers[endpoint] = handler;
            const node = savedNode();

            const editor = await openEditDialog(node);
            await flush();
            editor.oneditsave?.call(node as any);

            expect(node.device).toBe(DEVICE_ID);
            expect(node.event).toEqual(savedEvent);
            expect(node.capabilities).toEqual(savedCapabilities);
        });

        it('keeps the stored config when the capabilities of another event failed to load', async () => {
            deferredTranslations.resolve({});
            const node = savedNode();
            const editor = await openEditDialog(node);
            await loaded();

            handlers.deviceTriggerCapabilities = rejected();
            selectEvent('0');
            await flush();
            editor.oneditsave?.call(node as any);

            expect(node.event).toEqual(savedEvent);
            expect(node.capabilities).toEqual(savedCapabilities);
        });

        it('saves the selected event and extra field values once loaded', async () => {
            deferredTranslations.resolve({});
            const node = savedNode();

            const editor = await openEditDialog(node);
            await loaded();
            await typeInField('for', '10');
            editor.oneditsave?.call(node as any);

            expect(node.event).toEqual(savedEvent);
            expect(node.capabilities).toEqual([
                { ...savedCapabilities[0], value: 10 },
            ]);
        });

        it('saves no capabilities for an event without extra fields', async () => {
            deferredTranslations.resolve({});
            handlers.deviceTriggerCapabilities = resolved({
                success: true,
                data: [],
            });
            const node = savedNode();

            const editor = await openEditDialog(node);
            await vi.waitFor(() => expect(eventSelect().disabled).toBe(false));
            await flush();
            editor.oneditsave?.call(node as any);

            expect(node.capabilities).toEqual([]);
        });
    });

    describe('after the dialog has loaded', () => {
        it('shows only the latest event extra fields when the event changes while fields are loading', async () => {
            deferredTranslations.resolve({});
            await openEditDialog(savedNode());
            await loaded();

            const pending: JQuery.Deferred<unknown>[] = [];
            handlers.deviceTriggerCapabilities = () => {
                const d = jQuery.Deferred();
                pending.push(d);
                return d.promise();
            };
            selectEvent('0');
            selectEvent('1');
            pending[1].resolve({ success: true, data: capabilityFields });
            pending[0].resolve({
                success: true,
                data: [{ name: 'stale', type: 'string' }],
            });
            await flush();

            expect(extraFields().fields).toEqual(capabilityFields);
        });

        it.each([
            [
                'type',
                () =>
                    jQuery('#node-input-deviceType')
                        .val('action')
                        .trigger('change'),
            ],
            [
                'device',
                () =>
                    document.getElementById('ha-device')!.dispatchEvent(
                        new CustomEvent('value-changed', {
                            detail: { value: '' },
                        }),
                    ),
            ],
        ])(
            'ignores the extra fields that arrive after the %s was left',
            async (_, leave) => {
                deferredTranslations.resolve({});
                handlers.deviceActions = resolved({ success: true, data: [] });
                await openEditDialog(savedNode());
                await loaded();

                const late = jQuery.Deferred();
                handlers.deviceTriggerCapabilities = () => late.promise();
                selectEvent('0');
                leave();
                late.resolve({ success: true, data: capabilityFields });
                await flush();

                expect(extraFields().fields).toEqual([]);
            },
        );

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
            await loaded();

            jQuery('#node-input-deviceType').val('action').trigger('change');
            await flush();

            expect(eventOptions().map((o) => o.text)).toEqual(['toggle']);
            expect(extraFields().fields).toEqual([]);
        });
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
});
