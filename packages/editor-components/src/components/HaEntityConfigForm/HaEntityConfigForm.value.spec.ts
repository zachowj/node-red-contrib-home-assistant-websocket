// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { setHaDataSource } from '../../data/ha-data-source.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import { entityConfigOptions } from './fields/index.js';
import type {
    EntityConfigEntry,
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

async function mount(type: string, value: EntityConfigEntry[]) {
    await import('./HaEntityConfigForm.js');
    const el = document.createElement('ha-ws-entity-config-form');
    el.entityType = type;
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

describe('ha-ws-entity-config-form value', () => {
    // runs first: the element must not be defined yet
    it('keeps a value set before it is defined', async () => {
        const el = document.createElement('ha-ws-entity-config-form');
        document.body.append(el);
        el.entityType = 'switch';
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
});

describe('ha-ws-entity-config-form companion hint', () => {
    let source: ReturnType<typeof installFakeHaDataSource>;

    beforeEach(() => {
        setHaDataSource(undefined);
        source = installFakeHaDataSource();
    });

    async function mountWithId(version?: string, id = 'abc') {
        if (version) source.set('server', 'integrationVersion', version);
        const { el } = await mount('sensor', [
            { property: 'object_id', value: id },
        ]);
        el.serverId = 'server';
        await settle(el);
        return el;
    }

    const hint = async (el: HaEntityConfigForm) => {
        await settle(el);
        return row(el, 'object_id').querySelector('ha-ws-alert');
    };

    it('says which version is needed and links to the releases', async () => {
        const el = await mountWithId('5.1.0');
        const alert = (await hint(el))!;
        expect(alert.textContent).toContain('5.2.0 or newer');
        const link = alert.querySelector('a')!;
        expect(link.getAttribute('href')).toBe(
            'https://github.com/zachowj/hass-node-red/releases',
        );
        expect(link.target).toBe('_blank');
    });

    it.each(['5.2.0', '5.10.0', '6.0.0', undefined])(
        'has no hint when the companion is %s',
        async (version) => {
            expect(await hint(await mountWithId(version))).toBeNull();
        },
    );

    it('has no hint without a server', async () => {
        const el = await mountWithId('5.1.0');
        el.serverId = '_ADD_';
        expect(await hint(el)).toBeNull();
    });

    it('follows the entity ID as it is typed, a blank one included', async () => {
        const el = await mountWithId('5.1.0', '');
        expect(await hint(el)).toBeNull();
        // invalid, as validation reads it, and so entered
        await type(el, 'object_id', '  ');
        expect(input(el, 'object_id').getAttribute('aria-invalid')).toBe(
            'true',
        );
        expect(await hint(el)).not.toBeNull();
        await type(el, 'object_id', '');
        expect(await hint(el)).toBeNull();
    });

    it('follows the version and the server', async () => {
        const el = await mountWithId();
        expect(await hint(el)).toBeNull();

        source.set('server', 'integrationVersion', '5.1.0');
        expect(await hint(el)).not.toBeNull();

        source.set('other', 'integrationVersion', '5.2.0');
        el.serverId = 'other';
        expect(await hint(el)).toBeNull();
        source.set('server', 'integrationVersion', '5.0.0');
        expect(await hint(el)).toBeNull();
    });

    it('stays single after the type changes', async () => {
        const el = await mountWithId('5.1.0');
        el.entityType = 'switch';
        await settle(el);
        expect(
            row(el, 'object_id').querySelectorAll('ha-ws-alert'),
        ).toHaveLength(1);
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

    it('keeps the value, and shows markup as text after a type change', async () => {
        const { el } = await mount('switch', [
            { property: 'icon', value: 'mdi:sun' },
        ]);
        el.runtimeValues = { name: '<b>New</b>', icon: 'mdi:moon' };
        el.entityType = 'sensor';
        await settle(el);
        expect(note(el, 'name')).toContain('<b>New</b>');
        expect(get(el, 'icon')).toBe('mdi:sun');
        expect(el.shadowRoot!.querySelectorAll('.runtime')).toHaveLength(2);
    });
});

describe('ha-ws-entity-config-form options', () => {
    it.each(Object.keys(stored))(
        'labels every row and choice of a %s',
        async (entityType) => {
            const { el } = await mount(entityType, []);
            const texts = entityConfigOptions(entityType).flatMap((option) => {
                const field = row(el, option.id).querySelector<
                    HTMLElement & { label: string }
                >(
                    '[label], ha-ws-text-field, ha-ws-number-field, ha-ws-compound-field, ha-ws-editable-list',
                )!;
                const choices =
                    option.type === 'select'
                        ? select(el, option.id).items.map((item) => item.label)
                        : [];
                return [field.label, ...choices];
            });
            // a string that is missing reads as its key
            expect(
                texts.filter((t) => t?.startsWith('entityConfigForm')),
            ).toEqual([]);
        },
    );

    it('gives a type without options of its own the shared ones', () => {
        const shared = entityConfigOptions('mystery').map((o) => o.id);
        expect(shared.length).toBeGreaterThan(0);
        expect(
            entityConfigOptions('sensor')
                .map((o) => o.id)
                .slice(0, shared.length),
        ).toEqual(shared);
    });

    it('has a row and a value per option, in order', async () => {
        const { el } = await mount('sensor', []);
        const ids = entityConfigOptions('sensor').map((o) => o.id);
        expect(
            [
                ...el.shadowRoot!.querySelectorAll<HTMLElement>('[data-field]'),
            ].map((r) => r.dataset.field),
        ).toEqual(ids);
        expect(ids.slice(0, 4)).toEqual([
            'name',
            'object_id',
            'icon',
            'entity_picture',
        ]);
    });

    it('has no rows without a type', async () => {
        expect(entityConfigOptions('')).toEqual([]);
        const { el } = await mount('', []);
        expect(el.value).toEqual([]);
        expect(el.shadowRoot!.querySelector('[data-field]')).toBeNull();
    });

    it('keeps a number that is no number as it is', async () => {
        const { el } = await mount('number', [
            { property: 'min_value', value: 'abc' },
        ]);
        expect(get(el, 'min_value')).toBe('abc');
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
