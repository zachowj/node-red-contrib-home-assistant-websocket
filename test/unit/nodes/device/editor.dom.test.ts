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
    createOutputs: vi.fn(),
    getOutputs: vi.fn(() => []),
    loadData: vi.fn(),
    setTypes: vi.fn(),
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
            <div class="form-row"><div id="ha-device"></div></div>
            <div class="form-row">
                <label for="event">trigger</label>
                <select id="event" disabled></select>
            </div>
            <input type="text" id="node-input-exposeAsEntityConfig" />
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
        vi.resetModules();
        deferredTranslations = jQuery.Deferred();
        handlers = {
            translations: () => deferredTranslations.promise(),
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
            VirtualSelect: {
                init: (options: { ele: string; selectedValue?: string }) => {
                    const ele = document.querySelector(options.ele) as any;
                    ele.value = options.selectedValue ?? '';
                    ele.setOptions = vi.fn();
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

            await new Promise((resolve) => setTimeout(resolve, 600));
            jQuery('#node-input-server').trigger('change');
            await flush();

            expect(selectedEventIndex()).toBe('1');
            expect(jQuery('#deviceExtra-for').val()).toBe('5');
        });
    });

    describe('clicking Done', () => {
        it('keeps the stored config when events are still loading', async () => {
            deferredTranslations.resolve({});
            handlers.deviceTriggers = () => jQuery.Deferred().promise();
            const node = savedNode();

            const editor = await openEditDialog(node);
            await flush();
            editor.oneditsave?.call(node as any);

            expect(node.device).toBe(DEVICE_ID);
            expect(node.event).toEqual(savedEvent);
            expect(node.capabilities).toEqual(savedCapabilities);
        });

        it('keeps the stored config when loading events failed', async () => {
            deferredTranslations.resolve({});
            handlers.deviceTriggers = rejected();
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
            await flush();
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
});
