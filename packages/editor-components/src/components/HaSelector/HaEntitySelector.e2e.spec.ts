import './HaEntitySelector.js';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
    entities,
    installFakeHaDataSource,
} from '../../test-helpers/fake-ha-data-source.js';
import type { EntityFilter } from '../../utils/field-schema.js';
import type { HaEntitySelector } from './HaEntitySelector.js';

const items = [
    { value: 'light.kitchen', label: 'Kitchen Light' },
    { value: 'light.living_room', label: 'Living Room Light' },
    { value: 'lock.front_door', label: 'Front Door' },
    { value: 'sensor.temperature', label: 'sensor.temperature' },
];

async function mount(props: Partial<HaEntitySelector> = {}) {
    const el = document.createElement(
        'ha-ws-entity-selector',
    ) as HaEntitySelector;
    Object.assign(el, { items, label: 'Entity' }, props);
    const changes: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        changes.push((e as CustomEvent<{ value: unknown }>).detail.value),
    );
    const after = document.createElement('button');
    after.textContent = 'after';
    document.body.append(el, after);
    await el.updateComplete;
    return { el, changes };
}

const root = (el: HaEntitySelector) => el.shadowRoot!;
const field = (el: HaEntitySelector) =>
    root(el).querySelector<HTMLButtonElement>('#control')!;
const dialog = (el: HaEntitySelector) =>
    root(el).querySelector<HTMLElement>('[role="dialog"]')!;
const search = (el: HaEntitySelector) =>
    root(el).querySelector<HTMLInputElement>('.search input')!;
const options = (el: HaEntitySelector) => [
    ...root(el).querySelectorAll<HTMLElement>('[role="option"]'),
];
const names = (el: HaEntitySelector) =>
    options(el).map(
        (o) =>
            o.querySelector('.nrwc-label')?.textContent ??
            o.textContent?.trim(),
    );
/** The option the search input points at. */
const active = (el: HaEntitySelector) => {
    const id = search(el)?.getAttribute('aria-activedescendant');
    const option = id ? root(el).getElementById(id) : null;
    return option?.getAttribute('data-value');
};
const focused = (el: HaEntitySelector) => root(el).activeElement;

const isOpen = (el: HaEntitySelector) =>
    dialog(el).matches(':popover-open') &&
    field(el).getAttribute('aria-expanded') === 'true';

async function open(el: HaEntitySelector, keys = '{Enter}') {
    field(el).focus();
    await userEvent.keyboard(keys);
    await expect.poll(() => focused(el)).toBe(search(el));
    await expect.poll(() => options(el).length).toBeGreaterThan(0);
}

async function expectClosed(el: HaEntitySelector) {
    await expect.poll(() => isOpen(el)).toBe(false);
    await expect.poll(() => focused(el)).toBe(field(el));
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('picker field', () => {
    it('is a labelled combobox that says it opens a dialog', async () => {
        const { el } = await mount({ value: 'light.kitchen' });
        const control = field(el);
        expect(control.getAttribute('role')).toBe('combobox');
        expect(control.getAttribute('aria-haspopup')).toBe('dialog');
        expect(control.getAttribute('aria-expanded')).toBe('false');
        expect(control.getAttribute('aria-controls')).toBe(dialog(el).id);
        expect(control.getAttribute('aria-labelledby')).toBe('label');
        expect(dialog(el).getAttribute('aria-label')).toBe('Entity');
        expect(root(el).getElementById('label')!.textContent).toBe('Entity');
    });

    it('shows the name over the id', async () => {
        const { el } = await mount({ value: 'light.kitchen' });
        expect(field(el).querySelector('.name')!.textContent).toBe(
            'Kitchen Light',
        );
        expect(field(el).querySelector('.detail')!.textContent).toBe(
            'light.kitchen',
        );
        expect(
            getComputedStyle(field(el).querySelector('.detail')!).fontFamily,
        ).toContain('monospace');
    });

    it('has the row label, helper and error', async () => {
        const { el } = await mount({
            helper: 'Pick one',
            error: 'Required',
            required: true,
        });
        const control = field(el);
        expect(control.getAttribute('aria-describedby')).toBe('error helper');
        expect(control.getAttribute('aria-invalid')).toBe('true');
        expect(control.getAttribute('aria-required')).toBe('true');
    });

    it('takes focus from a label click without opening', async () => {
        const { el } = await mount();
        await userEvent.click(root(el).getElementById('label')!);
        expect(focused(el)).toBe(field(el));
        expect(isOpen(el)).toBe(false);
    });

    it.each(['{Enter}', ' ', '{ArrowDown}', '{ArrowUp}'])(
        'opens with %j and focuses the search',
        async (key) => {
            const { el, changes } = await mount();
            await open(el, key);
            expect(isOpen(el)).toBe(true);
            expect(changes).toEqual([]);
        },
    );

    it('opens on a printable key and types it into the search', async () => {
        const { el, changes } = await mount();
        await open(el, 'ki');
        expect(isOpen(el)).toBe(true);
        expect(search(el).value).toBe('ki');
        expect(changes).toEqual([]);
    });

    it('replaces a chosen value from a typed key', async () => {
        const { el, changes } = await mount({ value: 'light.kitchen' });
        await open(el, 'z');
        expect(search(el).value).toBe('z');
        expect(el.value).toBe('light.kitchen');
        expect(changes).toEqual([]);
    });

    it('opens an uppercase character seeded as typed', async () => {
        const { el } = await mount();
        await open(el, 'K');
        expect(search(el).value).toBe('K');
    });

    it('opens on Space with an empty search', async () => {
        const { el } = await mount();
        await open(el, ' ');
        expect(search(el).value).toBe('');
    });

    it('leaves a typed key alone while the picker is open', async () => {
        const { el } = await mount();
        await open(el);
        const event = new KeyboardEvent('keydown', {
            key: 'k',
            bubbles: true,
            cancelable: true,
        });
        field(el).dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
    });

    it('ignores a key held with a modifier', async () => {
        const { el } = await mount();
        field(el).focus();
        await userEvent.keyboard('{Control>}k{/Control}');
        expect(isOpen(el)).toBe(false);
    });

    it.each(['{Delete}', '{Backspace}'])('clears with %j', async (key) => {
        const { el, changes } = await mount({ value: 'light.kitchen' });
        field(el).focus();
        await userEvent.keyboard(key);
        expect(el.value).toBe('');
        expect(changes).toEqual(['']);
        expect(isOpen(el)).toBe(false);
    });

    it('does not open when disabled', async () => {
        const { el } = await mount({ disabled: true });
        expect(field(el).disabled).toBe(true);
    });
});

describe('picker popover', () => {
    it('has a search with combobox semantics over the list', async () => {
        const { el } = await mount({ value: 'lock.front_door' });
        await open(el);
        const input = search(el);
        expect(input.getAttribute('role')).toBe('combobox');
        expect(input.getAttribute('aria-autocomplete')).toBe('list');
        expect(input.getAttribute('aria-expanded')).toBe('true');
        expect(input.getAttribute('aria-controls')).toBe(
            root(el).querySelector('[role="listbox"]')!.id,
        );
        await expect.poll(() => active(el)).toBe('lock.front_door');
        expect(names(el)).toEqual(items.map((i) => i.label));
    });

    it.each(['{Escape}', '{Tab}', '{Shift>}{Tab}{/Shift}'])(
        'closes with %j and returns focus to the field',
        async (key) => {
            const { el, changes } = await mount();
            await open(el);
            await userEvent.keyboard(key);
            await expectClosed(el);
            expect(changes).toEqual([]);
        },
    );

    it('moves with the arrows and picks with Enter', async () => {
        const { el, changes } = await mount();
        await open(el);
        await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}');
        await expect.poll(() => active(el)).toBe('light.living_room');
        await userEvent.keyboard('{Enter}');
        await expectClosed(el);
        expect(el.value).toBe('light.living_room');
        expect(changes).toEqual(['light.living_room']);
    });

    it('moves by ten with PageDown and to the ends with Ctrl+Home/End', async () => {
        const many = Array.from({ length: 40 }, (_, i) => ({
            value: `sensor.s${i}`,
            label: `Sensor ${i}`,
        }));
        const { el } = await mount({ items: many });
        await open(el);
        await userEvent.keyboard('{PageDown}');
        await expect.poll(() => active(el)).toBe('sensor.s10');
        await userEvent.keyboard('{Control>}{End}{/Control}');
        await expect.poll(() => active(el)).toBe('sensor.s39');
        await userEvent.keyboard('{PageUp}');
        await expect.poll(() => active(el)).toBe('sensor.s29');
        await userEvent.keyboard('{Control>}{Home}{/Control}');
        await expect.poll(() => active(el)).toBe('sensor.s0');
    });

    it('searches, announces the count and picks on click', async () => {
        const { el, changes } = await mount();
        await open(el);
        await userEvent.keyboard('living');
        await expect.poll(() => names(el)[0]).toBe('Living Room Light');
        const status = () =>
            root(el).querySelector('[role="status"]')!.textContent?.trim();
        await expect.poll(status).toBe('Results: 1');
        await userEvent.click(options(el)[0]);
        await expectClosed(el);
        expect(changes).toEqual(['light.living_room']);
    });

    it('closes on a press outside without changing anything', async () => {
        const { el, changes } = await mount({ value: 'light.kitchen' });
        await open(el);
        await userEvent.click(document.querySelector('button')!);
        await expect.poll(() => isOpen(el)).toBe(false);
        expect(changes).toEqual([]);
    });
});

describe('picker scrolling', () => {
    it('scrolls only the list, never the popover around it', async () => {
        const many = Array.from({ length: 30 }, (_, i) => ({
            value: `calendar.number_${i}`,
            label: `calendar.number_${i}`,
            description: `Calendar ${i}`,
        }));
        const { el } = await mount({ items: many });
        await open(el);

        const popover = dialog(el);
        const list = root(el).querySelector<HTMLElement>('.nrwc-listbox')!;
        expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
        expect({
            popover: popover.scrollHeight,
        }).toEqual({ popover: popover.clientHeight });
    });
});

describe('picker custom values', () => {
    it('takes typed text only through the "Use …" row', async () => {
        const { el, changes } = await mount();
        await open(el);
        await userEvent.keyboard('zzz.custom');
        await expect.poll(() => names(el)).toEqual(['Use “zzz.custom”']);
        await userEvent.keyboard('{Enter}');
        await expectClosed(el);
        expect(el.value).toBe('zzz.custom');
        expect(changes).toEqual(['zzz.custom']);
    });

    it('keeps the best match active above the "Use …" row', async () => {
        const { el } = await mount();
        await open(el);
        await userEvent.keyboard('kitch');
        await expect
            .poll(() => names(el))
            .toEqual(['Kitchen Light', 'Use “kitch”']);
        await expect.poll(() => active(el)).toBe('light.kitchen');
    });

    it('offers no "Use …" row for the id of an item', async () => {
        const { el } = await mount();
        await open(el);
        await userEvent.keyboard('light.kitchen');
        await expect.poll(() => names(el)).toEqual(['Kitchen Light']);
    });

    it('drops the typed text on Escape', async () => {
        const { el, changes } = await mount({ value: 'light.kitchen' });
        await open(el);
        await userEvent.keyboard('abc{Escape}');
        await expectClosed(el);
        expect(el.value).toBe('light.kitchen');
        expect(changes).toEqual([]);
        await open(el);
        expect(search(el).value).toBe('');
    });

    it('keeps keys typed in the search from the page', async () => {
        const { el } = await mount();
        const seen: string[] = [];
        const listen = (e: KeyboardEvent) => seen.push(e.key);
        await open(el);
        document.body.addEventListener('keydown', listen);
        await userEvent.keyboard('a{Backspace}{Delete}{ArrowDown}');
        document.body.removeEventListener('keydown', listen);
        expect(seen).toEqual([]);
    });
});

describe('freeform picker', () => {
    it('takes the typed text on Enter, also when items match it', async () => {
        const { el, changes } = await mount({ freeform: true });
        await open(el);
        await userEvent.keyboard('kitchen');
        await expect.poll(() => active(el)).toBe('kitchen');
        await userEvent.keyboard('{Enter}');
        expect(changes).toEqual(['kitchen']);
    });

    it('opens with the stored text, to be edited', async () => {
        const { el, changes } = await mount({
            freeform: true,
            value: '^light\\.',
        });
        await open(el);
        expect(search(el).value).toBe('^light\\.');

        await userEvent.keyboard('{End}k{Enter}');
        expect(changes).toEqual(['^light\\.k']);
    });

    it('replaces the stored text when typed over', async () => {
        const { el, changes } = await mount({
            freeform: true,
            value: '^light',
        });
        await open(el);
        await userEvent.keyboard('door{Enter}');
        expect(changes).toEqual(['door']);
    });
});

describe('picker values filled in at runtime', () => {
    // eslint-disable-next-line no-template-curly-in-string
    it.each(['light.{{topic}}', '${ROOM_LIGHT}'])(
        'opens with %s, to be edited',
        async (value) => {
            const { el, changes } = await mount({ value });
            await open(el);
            expect(search(el).value).toBe(value);

            // `{` and `[` are syntax to userEvent.keyboard
            await userEvent.keyboard('{End}');
            await userEvent.keyboard('_2{Enter}');
            expect(changes).toEqual([`${value}_2`]);
        },
    );
});

describe('picker filters', () => {
    const filter = (f: Partial<EntityFilter>): EntityFilter => ({
        domain: [],
        integration: [],
        device_class: [],
        supported_features: [],
        ...f,
    });

    async function mountFiltered(filters: EntityFilter[], registry = true) {
        const fake = installFakeHaDataSource();
        const entry = (id: string, attributes = {}) => [
            id,
            {
                entity_id: id,
                state: 'on',
                attributes: { friendly_name: id.toUpperCase(), ...attributes },
            },
        ];
        fake.set(
            'server',
            'entities',
            Object.fromEntries([
                entry('light.a', { supported_features: 4 }),
                entry('binary_sensor.b', { device_class: 'motion' }),
                entry('light.c'),
            ]),
        );
        if (registry) {
            fake.set('server', 'entityRegistry', [
                { id: '1', entity_id: 'light.a', platform: 'zha' },
                { id: '2', entity_id: 'binary_sensor.b', platform: 'zha' },
                { id: '3', entity_id: 'light.c', platform: 'hue' },
            ]);
        }
        const { el } = await mount({
            items: undefined,
            serverId: 'server',
            filters,
        });
        await open(el);
        return el;
    }

    it('narrows by integration', async () => {
        const el = await mountFiltered([filter({ integration: ['hue'] })]);
        expect(names(el)).toEqual(['LIGHT.C']);
    });

    it('does not empty the picker when the registry is not loaded', async () => {
        const el = await mountFiltered(
            [filter({ integration: ['hue'] })],
            false,
        );
        expect(names(el)).toEqual(['BINARY_SENSOR.B', 'LIGHT.A', 'LIGHT.C']);
    });

    it('narrows by device class', async () => {
        const el = await mountFiltered([filter({ device_class: ['motion'] })]);
        expect(names(el)).toEqual(['BINARY_SENSOR.B']);
    });

    it('narrows by supported features', async () => {
        const el = await mountFiltered([filter({ supported_features: [4] })]);
        expect(names(el)).toEqual(['LIGHT.A']);
    });

    it('offers what any entry matches', async () => {
        const el = await mountFiltered([
            filter({ integration: ['hue'] }),
            filter({ device_class: ['motion'] }),
        ]);
        expect(names(el)).toEqual(['BINARY_SENSOR.B', 'LIGHT.C']);
    });
});

describe('picker multi-select', () => {
    const rows = (el: HaEntitySelector) =>
        [...root(el).querySelectorAll('.entry .name')].map(
            (c) => c.textContent,
        );
    const rowFields = (el: HaEntitySelector) => [
        ...root(el).querySelectorAll<HTMLButtonElement>('.entry-field'),
    ];
    const removeButtons = (el: HaEntitySelector) => [
        ...root(el).querySelectorAll<HTMLButtonElement>('.entry-remove'),
    ];
    const two = ['light.kitchen', 'lock.front_door'];
    const shut = (el: HaEntitySelector) =>
        expect.poll(() => dialog(el).matches(':popover-open')).toBe(false);
    const shown = (el: HaEntitySelector) =>
        expect.poll(() => dialog(el).matches(':popover-open')).toBe(true);

    it('shows a row per value, each with a remove button, and no copy button', async () => {
        const { el } = await mount({ multiple: true, value: two });
        expect(rows(el)).toEqual(['Kitchen Light', 'Front Door']);
        expect(removeButtons(el).map((b) => b.ariaLabel)).toEqual([
            'Remove Kitchen Light',
            'Remove Front Door',
        ]);
        expect(root(el).querySelector('.copy')).toBeNull();
        // one empty row below them, in place of an add button
        const fields = rowFields(el);
        expect(fields).toHaveLength(3);
        expect(fields[2].ariaLabel).toBe('Add entity');
        expect(fields[2].textContent?.trim()).toBe('');
        expect(root(el).querySelector('button.add')).toBeNull();
    });

    it('adds a row below the others and closes after the pick', async () => {
        const { el, changes } = await mount({ multiple: true, value: two });
        await open(el);
        // the new row is empty until picked
        expect(rows(el)).toEqual(['Kitchen Light', 'Front Door']);
        expect(root(el).querySelectorAll('.entry')).toHaveLength(3);
        await userEvent.keyboard('{ArrowDown}{Enter}');
        await shut(el);
        await expect.poll(() => rows(el).length).toBe(3);
        expect(changes).toEqual([[...two, 'light.living_room']]);
        // filling the empty row adds the next empty one
        expect(root(el).querySelectorAll('.entry')).toHaveLength(4);
    });

    it('keeps the empty row when closed without a pick', async () => {
        const { el, changes } = await mount({ multiple: true, value: two });
        await open(el);
        await userEvent.keyboard('{Escape}');
        await shut(el);
        await expect
            .poll(() => root(el).querySelectorAll('.entry').length)
            .toBe(3);
        expect(rows(el)).toEqual(['Kitchen Light', 'Front Door']);
        expect(changes).toEqual([]);
    });

    it('changes one row with its own picker', async () => {
        const { el, changes } = await mount({ multiple: true, value: two });
        rowFields(el)[1].click();
        await shown(el);
        await expect.poll(() => focused(el)).toBe(search(el));
        await expect.poll(() => active(el)).toBe('lock.front_door');
        await userEvent.keyboard('{ArrowUp}{Enter}');
        await shut(el);
        expect(changes).toEqual([['light.kitchen', 'light.living_room']]);
    });

    it('keeps an id once', async () => {
        const { el, changes } = await mount({ multiple: true, value: two });
        rowFields(el)[0].click();
        await shown(el);
        await expect.poll(() => focused(el)).toBe(search(el));
        await userEvent.keyboard('Front{Enter}');
        await shut(el);
        expect(changes).toEqual([]);
    });

    it('removes a row with its button, keeping focus nearby', async () => {
        const { el } = await mount({ multiple: true, value: two });
        removeButtons(el)[0].click();
        expect(el.value).toEqual(['lock.front_door']);
        await expect.poll(() => focused(el) === rowFields(el)[0]).toBe(true);
        removeButtons(el)[0].click();
        expect(el.value).toEqual([]);
        await expect.poll(() => focused(el)).toBe(field(el));
    });

    it('removes a focused row with Delete', async () => {
        const { el } = await mount({ multiple: true, value: two });
        rowFields(el)[0].focus();
        await userEvent.keyboard('{Delete}');
        expect(el.value).toEqual(['lock.front_door']);
    });
});

describe('picker edge cases', () => {
    it('never takes away a selected id through "Use …"', async () => {
        const { el, changes } = await mount({ multiple: true, value: [] });
        await open(el);
        await userEvent.keyboard('zzz.custom');
        await expect.poll(() => names(el)).toEqual(['Use “zzz.custom”']);
        await userEvent.keyboard('{Enter}');
        expect(el.value).toEqual(['zzz.custom']);
        expect(changes).toEqual([['zzz.custom']]);
    });

    it('keeps the arrows working when the items shrink while open', async () => {
        const { el } = await mount();
        await open(el);
        await userEvent.keyboard('{Control>}{End}{/Control}');
        el.items = items.slice(0, 2);
        await expect.poll(() => names(el).length).toBe(2);
        await expect.poll(() => active(el)).toBe('light.kitchen');
        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(() => active(el)).toBe('light.living_room');
    });

    it('focuses the add button, not a row, on focus()', async () => {
        const { el } = await mount({
            multiple: true,
            value: ['light.kitchen'],
        });
        el.focus();
        expect(focused(el)).toBe(field(el));
    });
});

describe('picker with a data source', () => {
    const onServer = () => mount({ items: undefined, serverId: 's' });

    it('fills in an open picker as data arrives, keeping the active row', async () => {
        const fake = installFakeHaDataSource();
        const { el, changes } = await onServer();
        field(el).focus();
        await userEvent.keyboard('{Enter}');
        await expect.poll(() => focused(el)).toBe(search(el));
        expect(options(el)).toEqual([]);

        const kitchen: [string, string] = ['light.kitchen', 'Kitchen Light'];
        const porch: [string, string] = ['light.porch', 'Porch Light'];
        fake.set('s', 'entities', entities(kitchen, porch));
        await expect
            .poll(() => names(el))
            .toEqual(['Kitchen Light', 'Porch Light']);
        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(() => active(el)).toBe('light.porch');

        fake.set(
            's',
            'entities',
            entities(kitchen, porch, ['light.hall', 'Hall Light']),
        );
        await expect.poll(() => names(el).length).toBe(3);
        await expect.poll(() => active(el)).toBe('light.porch');
        expect(focused(el)).toBe(search(el));
        expect(changes).toEqual([]);
    });

    it('takes typed text while there is no data', async () => {
        installFakeHaDataSource();
        const { el, changes } = await onServer();
        field(el).focus();
        await userEvent.keyboard('{Enter}');
        await expect.poll(() => focused(el)).toBe(search(el));
        await userEvent.keyboard('light.later{Enter}');
        await expectClosed(el);
        expect(changes).toEqual(['light.later']);
    });

    it('returns focus after a server change while open', async () => {
        const fake = installFakeHaDataSource();
        fake.set('s', 'entities', entities(['light.kitchen']));
        const { el } = await onServer();
        await open(el);
        el.serverId = 'other';
        await expect.poll(() => options(el).length).toBe(0);
        await userEvent.keyboard('{Escape}');
        await expectClosed(el);
    });
});

describe('picker field controls', () => {
    it('focuses the field on focus()', async () => {
        const { el } = await mount({ value: 'light.kitchen' });
        el.focus();
        expect(focused(el)).toBe(field(el));
    });

    it.each(['{ArrowDown}', '{ArrowUp}'])('opens on %s', async (key) => {
        const { el } = await mount();
        field(el).focus();
        await userEvent.keyboard(key);
        await expect.poll(() => isOpen(el)).toBe(true);
    });

    it('opens and closes on a click of the field', async () => {
        const { el } = await mount();
        await userEvent.click(field(el));
        await expect.poll(() => isOpen(el)).toBe(true);
        await userEvent.click(field(el));
        await expect.poll(() => isOpen(el)).toBe(false);
    });

    it('leaves Ctrl+Enter to the editor and does not open', async () => {
        const { el } = await mount();
        field(el).focus();
        const event = new KeyboardEvent('keydown', {
            key: 'Enter',
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
        });
        field(el).dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
        await el.updateComplete;
        expect(dialog(el).matches(':popover-open')).toBe(false);
    });

    it('toggles a row’s picker with a click on that row', async () => {
        const { el } = await mount({
            multiple: true,
            value: ['light.kitchen', 'lock.front_door'],
        });
        const row = () =>
            root(el).querySelectorAll<HTMLButtonElement>('.entry-field')[0];
        await userEvent.click(row());
        await expect.poll(() => dialog(el).matches(':popover-open')).toBe(true);
        await userEvent.click(row());
        await expect
            .poll(() => dialog(el).matches(':popover-open'))
            .toBe(false);
    });

    it('clears a clearable value, keeping focus in the control', async () => {
        const { el, changes } = await mount({
            clearable: true,
            value: 'light.kitchen',
        });
        const clear = root(el).querySelector<HTMLButtonElement>('.clear')!;
        clear.click();
        await el.updateComplete;
        expect(changes.at(-1)).toBe('');
        expect(focused(el)).toBe(field(el));
        expect(
            root(el).querySelector<HTMLButtonElement>('.clear')!.disabled,
        ).toBe(true);
    });

    it('copies the id and shows it was copied', async () => {
        const written: string[] = [];
        const original = Object.getOwnPropertyDescriptor(
            navigator,
            'clipboard',
        );
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
                writeText: (text: string) => {
                    written.push(text);
                    return Promise.resolve();
                },
            },
        });
        try {
            const { el } = await mount({ value: 'light.kitchen' });
            const copy = () => root(el).querySelector<HTMLElement>('.copy')!;
            copy().click();
            await expect.poll(() => written).toEqual(['light.kitchen']);
            await expect
                .poll(() => copy().classList.contains('copied'))
                .toBe(true);
            // the tick goes back to the copy icon
            await expect
                .poll(() => copy().classList.contains('copied'))
                .toBe(false);
        } finally {
            if (original)
                Object.defineProperty(navigator, 'clipboard', original);
            else delete (navigator as { clipboard?: unknown }).clipboard;
        }
    });

    // Node-RED over plain HTTP on another host has no clipboard API
    it.each([
        [true, 'shows it was copied'],
        [false, 'does not say it was copied'],
    ])(
        'copies with the copy command, which returns %s, and %s',
        async (works) => {
            const clipboard = Object.getOwnPropertyDescriptor(
                navigator,
                'clipboard',
            );
            Object.defineProperty(navigator, 'clipboard', {
                configurable: true,
                value: undefined,
            });
            const command = vi
                .spyOn(document, 'execCommand')
                .mockReturnValue(works);
            try {
                const { el } = await mount({ value: 'light.kitchen' });
                const copy = root(el).querySelector<HTMLElement>('.copy')!;
                copy.click();
                await expect.poll(() => command.mock.calls).toEqual([['copy']]);
                await el.updateComplete;
                expect(copy.classList.contains('copied')).toBe(works);
            } finally {
                command.mockRestore();
                if (clipboard)
                    Object.defineProperty(navigator, 'clipboard', clipboard);
                else delete (navigator as { clipboard?: unknown }).clipboard;
            }
        },
    );

    it('copies nothing when there is no value', async () => {
        const { el } = await mount();
        const copy = root(el).querySelector<HTMLButtonElement>('.copy')!;
        expect(copy.disabled).toBe(true);
    });
});
