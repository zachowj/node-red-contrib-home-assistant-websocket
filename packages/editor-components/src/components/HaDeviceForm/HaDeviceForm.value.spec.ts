// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { DeviceEvent } from '../../data/ha-data-source.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { NRSelectField } from '../FormRow/NRSelectField.js';
import type { HaDeviceFields } from '../HaDeviceFields/HaDeviceFields.js';
import type { HaDeviceSelector } from '../HaSelector/HaDeviceSelector.js';
import type { DeviceFormStored, HaDeviceForm } from './HaDeviceForm.js';

beforeAll(() => {
    installRedTranslate();
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
});
afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
});

const press = (type: string, subtype: string): DeviceEvent => ({
    device_id: 'device1',
    domain: 'zha',
    type,
    subtype,
});
const triggers = [press('short', 'turn_on'), press('long', 'turn_off')];
const fields = [{ name: 'for', type: 'positive_time_period_dict' }];
const capabilities = [
    {
        name: 'for',
        type: 'positive_time_period_dict',
        value: 5,
        unit: 'minutes',
    },
];
const stored: DeviceFormStored = {
    device: 'device1',
    event: triggers[1],
    capabilities,
};

function fakeSource() {
    const fake = installFakeHaDataSource();
    fake.setDeviceEvents('s1', 'trigger', 'device1', triggers);
    fake.setDeviceFields('s1', 'trigger', 'short', fields);
    fake.setDeviceFields('s1', 'trigger', 'long', fields);
    return fake;
}

/** A promise a test settles when it likes. */
function deferred<T>() {
    let settle!: (value: T) => void;
    const promise = new Promise<T>((resolve) => (settle = resolve));
    return { promise, resolve: settle };
}

async function flush() {
    for (let i = 0; i < 5; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

async function mount(value: DeviceFormStored = stored, serverId = 's1') {
    await import('./HaDeviceForm.js');
    const el = document.createElement('ha-ws-device-form');
    el.triggerLabel = 'Trigger';
    el.actionLabel = 'Action';
    el.serverId = serverId;
    const notified: string[] = [];
    el.addEventListener('ha-ws-notify', (e) =>
        notified.push(String(e.detail.message)),
    );
    const changes: unknown[] = [];
    el.addEventListener('change', (e) =>
        changes.push((e as CustomEvent).detail.value),
    );
    el.value = value;
    document.body.append(el);
    await flush();
    return { el, notified, changes };
}

const part = <T extends Element = HTMLElement>(
    el: HaDeviceForm,
    selector: string,
) => el.shadowRoot!.querySelector<T>(selector)!;

const select = (el: HaDeviceForm) => part<NRSelectField>(el, '#event');
const extraFields = (el: HaDeviceForm) =>
    part<HaDeviceFields>(el, '#ha-device-fields');
const spinner = (el: HaDeviceForm) => part(el, '#ha-device-event-spinner');
const options = (el: HaDeviceForm) =>
    [...select(el).querySelectorAll('option')].map((o) => o.label);

/** Picks an event as the user does. */
function pickEvent(el: HaDeviceForm, index: string) {
    select(el).value = index;
    select(el).dispatchEvent(new Event('change'));
}

function pickDevice(el: HaDeviceForm, value: string) {
    part(el, '#ha-device').dispatchEvent(
        new CustomEvent('value-changed', { detail: { value } }),
    );
}

describe('ha-ws-device-form', () => {
    it('restores the stored event and fields, without an event', async () => {
        fakeSource();
        const { el, changes } = await mount();

        expect(select(el).disabled).toBe(false);
        expect(select(el).value).toBe('1');
        expect(el.value).toEqual(stored);
        expect(changes).toEqual([]);
    });

    it('takes properties set before the element is defined', async () => {
        fakeSource();
        const el = document.createElement('ha-ws-device-form-late');
        Object.assign(el, { serverId: 's1', type: 'trigger', value: stored });
        document.body.append(el);
        const { HaDeviceForm } = await import('./HaDeviceForm.js');
        customElements.define(
            'ha-ws-device-form-late',
            class extends HaDeviceForm {},
        );
        await flush();

        expect((el as unknown as HaDeviceForm).value).toEqual(stored);
    });

    it('loads with the type set after the value, keeping what is stored', async () => {
        const fake = fakeSource();
        fake.setDeviceEvents('s1', 'action', 'device1', triggers);
        fake.setDeviceFields('s1', 'action', 'long', fields);
        await import('./HaDeviceForm.js');
        const el = document.createElement('ha-ws-device-form');
        el.serverId = 's1';
        el.value = stored;
        el.type = 'action';
        document.body.append(el);
        await flush();

        expect(el.value?.event).toEqual(triggers[1]);
        expect(el.value?.capabilities).toEqual([
            { ...capabilities[0], valueType: 'value' },
        ]);
    });

    it('selects the first event when the stored one is gone', async () => {
        fakeSource();
        const { el } = await mount({ device: 'device1', event: undefined });

        expect(el.value?.event).toEqual(triggers[0]);
        expect(el.value?.capabilities).toEqual([]);
    });

    it('names the events by their translation, with the domain icon', async () => {
        const fake = fakeSource();
        fake.setTranslations('s1', 'device_automation', {
            'component.zha.device_automation.trigger_type.long':
                'Held "{subtype}"',
        });
        fake.setDomainIcons('s1', { zha: 'M0 0h1v1z' });
        const { el } = await mount();

        expect(options(el)).toEqual(['"turn_on" short', 'Held "turn_off"']);
        expect(select(el).querySelector('option')!.dataset.icon).toContain(
            'd="M0 0h1v1z"',
        );
    });

    it('names the entity an event acts on', async () => {
        const fake = fakeSource();
        fake.set('s1', 'entityRegistry', [
            { id: 'r1', entity_id: 'light.lamp' },
        ]);
        fake.set('s1', 'entities', {
            'light.lamp': {
                entity_id: 'light.lamp',
                state: 'on',
                attributes: { friendly_name: 'Lamp' },
            },
        });
        fake.setTranslations('s1', 'device_automation', {
            'component.zha.device_automation.trigger_type.short':
                'Press {entity_name}',
        });
        fake.setDeviceEvents('s1', 'trigger', 'device1', [
            { ...triggers[0], entity_id: 'r1' },
        ]);
        const { el } = await mount();

        expect(options(el)).toEqual(['Press Lamp']);
    });

    it('gives the extra fields their labels', async () => {
        fakeSource();
        const { el } = await mount();

        const { labels } = extraFields(el);
        expect(labels.hours).toContain('hours');
        expect(labels.minutes).toContain('minutes');
        expect(labels.seconds).toContain('seconds');
        expect(labels.report).toContain('Report');
        expect(labels.unknownType('x')).toContain('Unknown field type');
    });

    it('says there are no events without a device or a server', async () => {
        const fake = fakeSource();
        const events = vi.spyOn(fake.source, 'deviceEvents');
        const { el } = await mount({ device: '' });
        const { el: adding } = await mount(stored, '_ADD_');

        expect(options(el)).toHaveLength(1);
        expect(select(el).disabled).toBe(true);
        expect(adding.value).toBeUndefined();
        expect(events).not.toHaveBeenCalled();
    });

    it('hides the event list until a device is chosen', async () => {
        fakeSource();
        const { el } = await mount({ device: '' });
        const list = () => part(el, '.event');

        expect(part<HaDeviceSelector>(el, '#ha-device').placeholder).toBe(
            'Choose a device',
        );
        expect(list().hidden).toBe(true);
        pickDevice(el, 'device1');
        await flush();
        expect(list().hidden).toBe(false);
        pickDevice(el, '');
        await flush();
        expect(list().hidden).toBe(true);
    });

    it('gives an empty value once the user clears the device', async () => {
        fakeSource();
        const { el, changes } = await mount();
        const cleared = { device: '', event: undefined, capabilities: [] };

        pickDevice(el, '');
        await flush();

        expect(el.value).toEqual(cleared);
        expect(changes).toEqual([cleared]);
    });

    it('says there are no events only once the load answers', async () => {
        const fake = fakeSource();
        const { el } = await mount({ device: '' });
        const late = deferred<never[]>();
        vi.spyOn(fake.source, 'deviceEvents').mockReturnValueOnce(late.promise);

        pickDevice(el, 'device1');
        await flush();
        expect(options(el)).toEqual(['']);
        expect(select(el).disabled).toBe(true);

        late.resolve([]);
        await flush();
        expect(options(el)).toEqual(['No triggers']);
    });

    it.each([
        ['events are still loading', 'deviceEvents', undefined],
        ['loading events failed', 'deviceEvents', new Error()],
        ['capabilities are still loading', 'deviceCapabilities', undefined],
        ['loading capabilities failed', 'deviceCapabilities', new Error('no')],
    ] as const)('has no value while %s', async (_, method, error) => {
        const fake = fakeSource();
        vi.spyOn(fake.source, method).mockImplementation(() =>
            error ? Promise.reject(error) : new Promise(() => {}),
        );
        const { el, notified } = await mount();

        expect(el.value).toBeUndefined();
        expect(notified).toHaveLength(error ? 1 : 0);
    });

    it("tells of a failed load with Home Assistant's message", async () => {
        const fake = fakeSource();
        vi.spyOn(fake.source, 'deviceEvents').mockRejectedValue(
            new Error('gone'),
        );
        const { notified } = await mount();

        expect(notified).toEqual([
            expect.stringMatching(/^Error: .*triggers.* gone$/),
        ]);
    });

    it('tells of failed capabilities with no placeholder', async () => {
        const fake = fakeSource();
        vi.spyOn(fake.source, 'deviceCapabilities').mockRejectedValue(
            new Error('gone'),
        );
        const { notified } = await mount();

        expect(notified).toEqual([
            'Error: Failed to fetch capabilities for device. gone',
        ]);
    });

    it('has no value after the fields of another event failed to load', async () => {
        const fake = fakeSource();
        const { el } = await mount();

        vi.spyOn(fake.source, 'deviceCapabilities').mockRejectedValue(
            new Error(),
        );
        pickEvent(el, '0');
        await flush();

        expect(el.value).toBeUndefined();
        expect(extraFields(el).fields).toEqual([]);
    });

    it('reads the picked event and the edited fields, and says so', async () => {
        fakeSource();
        const { el, changes } = await mount();

        pickEvent(el, '0');
        await flush();
        await extraFields(el).updateComplete;
        const input = extraFields(
            el,
        ).shadowRoot!.querySelector<HTMLInputElement>(
            '[data-field="for"] input',
        )!;
        input.value = '10';
        input.dispatchEvent(new Event('input'));

        expect(el.value).toEqual({
            device: 'device1',
            event: triggers[0],
            capabilities: [
                {
                    name: 'for',
                    type: 'positive_time_period_dict',
                    value: 10,
                    unit: 'seconds',
                },
            ],
        });
        expect(changes).toHaveLength(2);
    });

    it('reads no capabilities for an event without extra fields', async () => {
        const fake = fakeSource();
        fake.setDeviceFields('s1', 'trigger', 'long', []);
        const { el } = await mount();

        expect(el.value?.capabilities).toEqual([]);
    });

    it('ignores events that belong to another device', async () => {
        const fake = fakeSource();
        fake.setDeviceEvents('s1', 'trigger', 'device2', triggers);
        const { el } = await mount({ ...stored, device: 'device2' });

        expect(options(el)).toEqual(['No triggers']);
        expect(el.value).toBeUndefined();
    });

    it("shows only the latest event's fields", async () => {
        const fake = fakeSource();
        const { el } = await mount();
        const loads = [deferred<typeof fields>(), deferred<typeof fields>()];
        let call = 0;
        vi.spyOn(fake.source, 'deviceCapabilities').mockImplementation(
            () => loads[call++].promise,
        );

        pickEvent(el, '0');
        pickEvent(el, '1');
        loads[1].resolve(fields);
        loads[0].resolve([{ name: 'stale', type: 'string' }]);
        await flush();

        expect(extraFields(el).fields).toEqual(fields);
    });

    it.each([
        ['type', (el: HaDeviceForm) => (el.type = 'action')],
        ['server', (el: HaDeviceForm) => (el.serverId = 's2')],
        ['device', (el: HaDeviceForm) => pickDevice(el, '')],
    ])(
        'drops the fields that arrive after the %s was left',
        async (_, leave) => {
            const fake = fakeSource();
            const { el } = await mount();
            const late = deferred<typeof fields>();
            vi.spyOn(fake.source, 'deviceCapabilities').mockReturnValue(
                late.promise,
            );

            pickEvent(el, '0');
            leave(el);
            late.resolve(fields);
            await flush();

            expect(extraFields(el).fields).toEqual([]);
            expect(el.value?.event).toBeUndefined();
        },
    );

    it('loads the events of another type, from the first', async () => {
        const fake = fakeSource();
        fake.setDeviceEvents('s1', 'action', 'device1', [
            { device_id: 'device1', domain: 'zha', type: 'toggle' },
        ]);
        const { el } = await mount();

        el.type = 'action';
        await flush();

        expect(options(el)).toEqual(['toggle']);
        expect(select(el).label).toBe('Action');
        expect(extraFields(el).fields).toEqual([]);
    });

    it('loads the events of another server, from the first', async () => {
        const fake = fakeSource();
        fake.setDeviceEvents('s2', 'trigger', 'device1', triggers);
        fake.setDeviceFields('s2', 'trigger', 'short', fields);
        const { el } = await mount();

        el.serverId = 's2';
        await flush();

        expect(el.value?.event).toEqual(triggers[0]);
        expect(el.value?.capabilities).toEqual([]);
    });

    it('keeps the selection when the same server is set again', async () => {
        const fake = fakeSource();
        const { el } = await mount();
        const events = vi.spyOn(fake.source, 'deviceEvents');

        el.serverId = 's1';
        await flush();

        expect(events).not.toHaveBeenCalled();
        expect(el.value).toEqual(stored);
    });

    it('shows a spinner for a load of 200 ms or more', async () => {
        const fake = fakeSource();
        const { el } = await mount();
        vi.spyOn(fake.source, 'deviceCapabilities').mockReturnValue(
            new Promise(() => {}),
        );
        vi.useFakeTimers();

        pickEvent(el, '0');
        await vi.advanceTimersByTimeAsync(199);
        expect(spinner(el).hidden).toBe(true);
        await vi.advanceTimersByTimeAsync(1);
        expect(spinner(el).hidden).toBe(false);
    });

    it('holds no device when the value is cleared', async () => {
        fakeSource();
        const { el } = await mount();

        el.value = undefined;
        await flush();

        expect(select(el).disabled).toBe(true);
        expect(el.value).toBeUndefined();
    });

    it('tells of actions that failed to load', async () => {
        const fake = fakeSource();
        vi.spyOn(fake.source, 'deviceEvents').mockRejectedValue(new Error());
        await import('./HaDeviceForm.js');
        const el = document.createElement('ha-ws-device-form');
        const notified: string[] = [];
        el.addEventListener('ha-ws-notify', (e) =>
            notified.push(String(e.detail.message)),
        );
        el.type = 'action';
        el.serverId = 's1';
        el.value = stored;
        document.body.append(el);
        await flush();

        expect(notified).toEqual([expect.stringMatching(/actions/)]);
    });

    it.each(['deviceEvents', 'translations'] as const)(
        'drops the events whose %s arrive after the device was left',
        async (method) => {
            const fake = fakeSource();
            const { el } = await mount({ device: '' });
            const late = deferred<never>();
            vi.spyOn(fake.source, method).mockReturnValueOnce(late.promise);

            pickDevice(el, 'device1');
            await flush();
            pickDevice(el, '');
            late.resolve((method === 'deviceEvents' ? triggers : {}) as never);
            await flush();

            expect(select(el).disabled).toBe(true);
            expect(el.value?.event).toBeUndefined();
        },
    );

    it('leaves an entity it cannot name unknown', async () => {
        const fake = fakeSource();
        fake.set('s1', 'entityRegistry', []);
        fake.setTranslations('s1', 'device_automation', {
            'component.zha.device_automation.trigger_type.short':
                'Press {entity_name}',
        });
        fake.setDeviceEvents('s1', 'trigger', 'device1', [
            triggers[0],
            { ...triggers[0], entity_id: 'gone' },
        ]);
        const { el } = await mount();

        expect(options(el)).toEqual([
            expect.stringMatching(/^Press <.+>$/),
            expect.stringMatching(/^Press <.+>$/),
        ]);
    });

    it.each([
        [
            'its registry name',
            { name: 'Named' },
            { friendly_name: 'x' },
            'Named',
        ],
        ['its id, without a friendly name', {}, {}, 'light.desk lamp'],
        ['nothing, for a null one', {}, { friendly_name: null }, ''],
        ['its original name', { original_name: 'Orig' }, undefined, 'Orig'],
        ['its id, without a state', {}, undefined, 'light.desk_lamp'],
    ])('names an entity by %s', async (_, entry, attributes, name) => {
        const fake = fakeSource();
        const entityId = 'light.desk_lamp';
        fake.set('s1', 'entityRegistry', [
            { id: 'r1', entity_id: entityId, ...entry },
        ]);
        fake.set(
            's1',
            'entities',
            attributes
                ? {
                      [entityId]: {
                          entity_id: entityId,
                          state: 'on',
                          attributes: attributes as Record<string, unknown>,
                      },
                  }
                : {},
        );
        fake.setTranslations('s1', 'device_automation', {
            'component.zha.device_automation.trigger_type.short':
                '[{entity_name}]',
        });
        fake.setDeviceEvents('s1', 'trigger', 'device1', [
            { ...triggers[0], entity_id: 'r1' },
        ]);
        const { el } = await mount();

        expect(options(el)).toEqual([`[${name}]`]);
    });

    it('tells of a name it could not fill in, and keeps the event', async () => {
        const fake = fakeSource();
        fake.setTranslations('s1', 'device_automation', {
            'component.zha.device_automation.trigger_type.short':
                'Press {entity_name}',
        });
        // without the registry the name can't be looked up
        fake.setDeviceEvents('s1', 'trigger', 'device1', [
            { ...triggers[0], entity_id: 'r1' },
        ]);
        const { el, notified } = await mount();

        expect(options(el)).toEqual(['Press {entity_name}']);
        expect(notified).toHaveLength(1);
    });

    it('does nothing on a change with no event to pick', async () => {
        fakeSource();
        const { el, changes } = await mount({ device: '' });

        pickEvent(el, '0');
        await flush();

        expect(changes).toEqual([]);
    });

    it("keeps the event select's value-changed to itself", async () => {
        fakeSource();
        const { el } = await mount();
        const stray = vi.fn();
        el.addEventListener('value-changed', stray);

        select(el).dispatchEvent(
            new CustomEvent('value-changed', {
                bubbles: true,
                composed: true,
            }),
        );

        expect(stray).not.toHaveBeenCalled();
    });
});
