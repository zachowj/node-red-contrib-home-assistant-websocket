// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import {
    entityConfigLabels,
    entityConfigOptions,
} from '../../test-helpers/entity-config.js';
import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type {
    EntityConfigEntry,
    EntityConfigField,
    HaEntityConfigForm,
} from './HaEntityConfigForm.js';

beforeAll(() => installRedTranslate());
afterEach(() => {
    document.body.innerHTML = '';
});

async function settle(el: Element) {
    await (el as HaEntityConfigForm).updateComplete;
    for (const child of el.shadowRoot?.querySelectorAll('*') ?? []) {
        if (!('updateComplete' in child)) continue;
        await settle(child);
    }
}

async function mount(
    type: string,
    value: EntityConfigEntry[],
    options = entityConfigOptions(type),
) {
    await import('./HaEntityConfigForm.js');
    const el = document.createElement('ha-ws-entity-config-form');
    el.labels = entityConfigLabels;
    el.entityType = type;
    el.options = options;
    el.value = value;
    const events: EntityConfigEntry[][] = [];
    el.addEventListener('change', (e) =>
        events.push((e as CustomEvent).detail?.value),
    );
    document.body.append(el);
    await settle(el);
    return { el, events };
}

const row = (el: HaEntityConfigForm, id: string) =>
    el.shadowRoot!.querySelector<HTMLElement>(`[data-field="${id}"]`)!;

const find = <T extends Element>(el: Element, selector: string) =>
    el.shadowRoot!.querySelector<T>(selector)!;

const input = (el: HaEntityConfigForm, id: string) =>
    find<HTMLInputElement>(
        row(el, id).querySelector('ha-ws-text-field, ha-ws-number-field')!,
        'input',
    );

const select = (el: HaEntityConfigForm, id: string) =>
    row(el, id).querySelector('ha-ws-select')!;

async function type(el: HaEntityConfigForm, id: string, text: string) {
    const field = input(el, id);
    field.value = text;
    field.dispatchEvent(new Event('input'));
    await settle(el);
}

async function pick(el: HaEntityConfigForm, id: string, value: string) {
    select(el, id).dispatchEvent(
        new CustomEvent('value-changed', {
            detail: { value },
            bubbles: true,
            composed: true,
        }),
    );
    await settle(el);
}

const get = (el: HaEntityConfigForm, property: string) =>
    el.value.find((c) => c.property === property)?.value;

/** A stored config with every option of the type set. */
const stored: Record<string, Record<string, EntityConfigEntry['value']>> = {
    binary_sensor: { entity_category: 'config', device_class: 'door' },
    button: { entity_category: 'diagnostic', device_class: 'restart' },
    number: {
        device_class: 'temperature',
        unit_of_measurement: '°F',
        min_value: 0,
        max_value: -12.5,
        step_value: '',
        mode: 'slider',
    },
    select: { options: ['a', ' b ', 'a', ''] },
    sensor: {
        device_class: 'aqi',
        unit_of_measurement: 'anything',
        state_class: 'total',
        last_reset: '2024-03-04T05:06:07.890Z',
    },
    switch: { device_class: 'outlet' },
    text: { mode: 'password', min_length: 1, max_length: '', pattern: '^a$' },
    time: {},
};

const complete = (type: string) =>
    entityConfigOptions(type).map(({ id }) => ({
        property: id,
        value:
            {
                name: ' My Entity ',
                object_id: 'my_entity',
                icon: 'mdi:abc',
                entity_picture: '',
                entity_category: '',
                ...stored[type],
            }[id] ?? '',
    }));

const dateField: EntityConfigField[] = [
    { id: 'day', label: 'Day', type: 'date' },
];

describe('ha-ws-entity-config-form value', () => {
    // runs first: the element must not be defined yet
    it('keeps a value set before it is defined', async () => {
        const el = document.createElement('ha-ws-entity-config-form');
        document.body.append(el);
        el.entityType = 'switch';
        el.options = entityConfigOptions('switch');
        el.value = complete('switch');
        expect(customElements.get('ha-ws-entity-config-form')).toBeUndefined();

        await import('./HaEntityConfigForm.js');
        await settle(el);

        expect(el.value).toEqual(complete('switch'));
        expect(input(el, 'object_id').value).toBe('my_entity');
    });

    it.each(Object.keys(stored))(
        'reads back a stored %s config as it was set, without events',
        async (entityType) => {
            const value = complete(entityType);
            const { el, events } = await mount(
                entityType,
                structuredClone(value),
            );
            expect(el.value).toEqual(value);
            expect(events).toEqual([]);
        },
    );

    it('keeps unknown select values and units', async () => {
        const value = complete('number').map((c) =>
            ['entity_category', 'device_class', 'mode'].includes(c.property)
                ? { ...c, value: `new_${c.property}` }
                : c,
        );
        const { el } = await mount('number', structuredClone(value));
        expect(el.value).toEqual(value);

        el.value = [
            { property: 'device_class', value: 'power' },
            { property: 'unit_of_measurement', value: 'GW' },
        ];
        await settle(el);
        expect(get(el, 'unit_of_measurement')).toBe('GW');
        expect(select(el, 'unit_of_measurement').value).toBe('GW');
    });

    it('reads back a date, and leaves a blank one out', async () => {
        const value = [{ property: 'day', value: '2024-03-04T00:00:00.000Z' }];
        const { el } = await mount('sensor', value, dateField);
        expect(input(el, 'day').type).toBe('date');
        expect(input(el, 'day').value).toBe('2024-03-04');
        expect(el.value).toEqual(value);

        await type(el, 'day', '2025-01-02');
        expect(get(el, 'day')).toBe('2025-01-02T00:00:00.000Z');
        await type(el, 'day', '');
        expect(el.value).toEqual([]);
    });

    it('shows a datetime in local time and reads it as an ISO string', async () => {
        const local = new Date(2024, 2, 4, 5, 6);
        const { el } = await mount('sensor', [
            { property: 'last_reset', value: local.toISOString() },
        ]);
        expect(input(el, 'last_reset').type).toBe('datetime-local');
        expect(input(el, 'last_reset').value).toBe('2024-03-04T05:06');

        await type(el, 'last_reset', '2025-01-02T03:04');
        expect(get(el, 'last_reset')).toBe(
            new Date(2025, 0, 2, 3, 4).toISOString(),
        );
        await type(el, 'last_reset', '');
        expect(el.value.map((c) => c.property)).not.toContain('last_reset');
    });

    it('fills in what a new config lacks, in the order of the options', async () => {
        const { el } = await mount('text', [
            { property: 'gone', value: 'x' },
            { property: 'pattern', value: 'p' },
        ]);
        expect(el.value).toEqual([
            { property: 'name', value: '' },
            { property: 'object_id', value: '' },
            { property: 'icon', value: '' },
            { property: 'entity_picture', value: '' },
            { property: 'entity_category', value: '' },
            { property: 'mode', value: 'text' },
            { property: 'min_length', value: '' },
            { property: 'max_length', value: '' },
            { property: 'pattern', value: 'p' },
        ]);
        const sensor = await mount('sensor', []);
        expect(sensor.el.value.map((c) => c.property)).not.toContain(
            'last_reset',
        );
        const list = await mount('select', []);
        expect(get(list.el, 'options')).toEqual(['option1']);
    });

    it('takes user input, with numbers as numbers', async () => {
        const { el, events } = await mount('number', []);
        await type(el, 'name', 'Volume');
        await type(el, 'min_value', '5');
        await pick(el, 'mode', 'box');
        expect(get(el, 'name')).toBe('Volume');
        expect(get(el, 'min_value')).toBe(5);
        expect(get(el, 'mode')).toBe('box');
        expect(events).toHaveLength(3);
        expect(events.at(-1)).toEqual(el.value);

        await type(el, 'min_value', '');
        expect(get(el, 'min_value')).toBe('');
    });

    it('takes changes to the options list', async () => {
        const { el, events } = await mount('select', [
            { property: 'options', value: ['a'] },
        ]);
        const list = row(el, 'options').querySelector('ha-ws-editable-list')!;
        find<HTMLButtonElement>(list, '.add').click();
        await settle(el);
        expect(get(el, 'options')).toEqual(['a', '']);
        const second = list.shadowRoot!.querySelectorAll('input')[1];
        second.value = 'b';
        second.dispatchEvent(new Event('input'));
        await settle(el);
        expect(get(el, 'options')).toEqual(['a', 'b']);
        expect(events).toHaveLength(2);
        expect(events[1]).toEqual(el.value);
    });

    it('drops unsaved values when the type changes', async () => {
        const { el } = await mount('switch', [
            { property: 'name', value: 'Stored' },
        ]);
        await type(el, 'name', 'Typed');
        el.entityType = 'button';
        el.options = entityConfigOptions('button');
        await settle(el);
        expect(get(el, 'name')).toBe('Stored');
        expect(input(el, 'name').value).toBe('Stored');
    });
});

describe('ha-ws-entity-config-form units', () => {
    it('lists the units of the device class, or takes free text', async () => {
        const { el } = await mount('sensor', []);
        const unit = () => row(el, 'unit_of_measurement');
        expect(unit().querySelector('ha-ws-select')).toBeNull();

        await pick(el, 'device_class', 'power');
        expect(select(el, 'unit_of_measurement').items).toEqual([
            { value: 'W', label: 'W' },
            { value: 'kW', label: 'kW' },
        ]);
        expect(get(el, 'unit_of_measurement')).toBe('W');

        await pick(el, 'device_class', 'aqi');
        await type(el, 'unit_of_measurement', 'AQI');
        expect(get(el, 'unit_of_measurement')).toBe('AQI');
    });

    it('goes back to the stored unit when the device class changes', async () => {
        const { el } = await mount('number', [
            { property: 'device_class', value: 'temperature' },
            { property: 'unit_of_measurement', value: '°F' },
        ]);
        await pick(el, 'unit_of_measurement', 'K');
        await pick(el, 'device_class', 'power');
        expect(get(el, 'unit_of_measurement')).toBe('W');
        await pick(el, 'device_class', 'temperature');
        expect(get(el, 'unit_of_measurement')).toBe('°F');
    });
});

describe('ha-ws-entity-config-form entity ID', () => {
    it('shows the type as prefix and takes its placeholder from the name', async () => {
        const { el } = await mount('sensor', [
            { property: 'name', value: "Zoë's Sensor (1)" },
        ]);
        const field = row(el, 'object_id').querySelector('ha-ws-text-field')!;
        expect(field.prefix).toBe('sensor.');
        expect(input(el, 'object_id').placeholder).toBe('zoes_sensor_1');
        await type(el, 'name', 'Attic');
        expect(input(el, 'object_id').placeholder).toBe('attic');
    });

    it('marks an invalid ID', async () => {
        const { el } = await mount('sensor', []);
        const invalid = () =>
            input(el, 'object_id').getAttribute('aria-invalid');
        expect(invalid()).toBeNull();
        await type(el, 'object_id', 'Not Valid');
        expect(invalid()).toBe('true');
        await type(el, 'object_id', 'valid_1');
        expect(invalid()).toBeNull();
    });

    it('shows the companion hint only while there is an ID', async () => {
        const { el } = await mount('sensor', []);
        const hint = () => row(el, 'object_id').querySelector('ha-ws-alert');
        el.companionHint = true;
        await settle(el);
        expect(hint()).toBeNull();
        await type(el, 'object_id', 'abc');
        expect(hint()!.textContent).toContain(
            entityConfigLabels.companionAlert,
        );
        expect(hint()!.querySelector('a')).toBeNull();
        el.releasesUrl = 'https://example.com/releases';
        await settle(el);
        const link = hint()!.querySelector('a')!;
        expect(link.getAttribute('href')).toBe(el.releasesUrl);
        expect(link.textContent).toContain(entityConfigLabels.releases);
        el.companionHint = false;
        await settle(el);
        expect(hint()).toBeNull();
    });
});

describe('ha-ws-entity-config-form runtime values', () => {
    const note = (el: HaEntityConfigForm, id: string) =>
        row(el, id)
            .parentElement!.querySelector('.runtime')
            ?.textContent?.trim();

    it('shows a value that differs from the stored one', async () => {
        const { el } = await mount('select', [
            { property: 'name', value: 'Same' },
            { property: 'options', value: ['a'] },
        ]);
        el.runtimeValues = { name: 'Same', icon: 'mdi:x', options: ['a', 'b'] };
        await settle(el);
        expect(note(el, 'name')).toBeUndefined();
        expect(note(el, 'icon')).toBe(
            'Current value, changed at runtime: mdi:x',
        );
        expect(note(el, 'options')).toBe(
            'Current value, changed at runtime: a, b',
        );
        // compared with the stored value, not with what is typed
        await type(el, 'name', 'Typed');
        expect(note(el, 'name')).toBeUndefined();
    });
});

describe('ha-ws-entity-config-form edge values', () => {
    const field = (id: string, type: string, extra = {}) =>
        ({ id, type, label: id, ...extra }) as unknown as EntityConfigField;

    it('copes with options and values that are missing', async () => {
        const { el } = await mount(
            'sensor',
            [{ property: 'count', value: 'abc' }],
            [
                field('count', 'number'),
                field('choice', 'select'),
                field('blank', 'select', { values: ['', 'a'] }),
                field('list', 'editableList'),
                field('other', 'nope'),
                field('object_id', 'object_id'),
            ],
        );

        expect(el.value.map((c) => c.value)).toEqual([
            'abc',
            '',
            '',
            [],
            '',
            '',
        ]);
    });

    it('takes a unit from the list only when the class has one', async () => {
        const { el } = await mount(
            'sensor',
            [],
            [
                field('device_class', 'select', { values: ['x'] }),
                field('unit_of_measurement', 'unit_of_measurement', {
                    values: { x: [] },
                }),
                field('second_unit', 'unit_of_measurement', {
                    values: ['m'],
                }),
            ],
        );

        expect(get(el, 'unit_of_measurement')).toBe('');
        expect(get(el, 'second_unit')).toBe('');
    });

    it('keeps edits when the same type is set again', async () => {
        const { el } = await mount('switch', []);
        await type(el, 'name', 'Typed');

        el.entityType = 'switch';
        expect(get(el, 'name')).toBe('Typed');

        el.value = undefined as unknown as EntityConfigEntry[];
        expect(get(el, 'name')).toBe('');
    });
});
