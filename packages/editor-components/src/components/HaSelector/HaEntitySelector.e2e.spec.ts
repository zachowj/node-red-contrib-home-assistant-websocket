import './HaEntitySelector.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
    entities,
    installFakeHaDataSource,
} from '../../test-helpers/fake-ha-data-source.js';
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

describe('picker multi-select', () => {
    const chips = (el: HaEntitySelector) =>
        [...root(el).querySelectorAll('.chip-label')].map((c) => c.textContent);
    const removeButtons = (el: HaEntitySelector) => [
        ...root(el).querySelectorAll<HTMLButtonElement>('.chip-remove'),
    ];
    const selected = (el: HaEntitySelector) =>
        options(el)
            .filter((o) => o.getAttribute('aria-selected') === 'true')
            .map((o) => o.getAttribute('data-value'));
    const two = ['light.kitchen', 'lock.front_door'];

    it('shows a chip per value and no copy button', async () => {
        const { el } = await mount({ multiple: true, value: two });
        expect(chips(el)).toEqual(['Kitchen Light', 'Front Door']);
        expect(removeButtons(el).map((b) => b.ariaLabel)).toEqual([
            'Remove Kitchen Light',
            'Remove Front Door',
        ]);
        expect(root(el).querySelector('.copy')).toBeNull();
    });

    it('stays open and toggles values in a multi-selectable list', async () => {
        const { el, changes } = await mount({ multiple: true, value: two });
        await open(el);
        const list = root(el).querySelector('[role="listbox"]')!;
        expect(list.getAttribute('aria-multiselectable')).toBe('true');
        await expect.poll(() => selected(el)).toEqual(two);

        await userEvent.keyboard('{ArrowDown}{Enter}');
        await expect.poll(() => chips(el).length).toBe(3);
        expect(isOpen(el)).toBe(true);
        expect(focused(el)).toBe(search(el));
        await expect.poll(() => active(el)).toBe('light.living_room');

        await userEvent.keyboard('{Enter}');
        await expect.poll(() => chips(el).length).toBe(2);
        expect(changes).toEqual([[...two, 'light.living_room'], two]);
    });

    it('removes the last chip with Backspace in an empty search only', async () => {
        const { el, changes } = await mount({ multiple: true, value: two });
        await open(el);
        await userEvent.keyboard('k{Backspace}');
        expect(changes).toEqual([]);
        await userEvent.keyboard('{Backspace}');
        expect(el.value).toEqual(['light.kitchen']);
    });

    it('moves between chips and the field with the arrows', async () => {
        const { el } = await mount({ multiple: true, value: two });
        field(el).focus();
        await userEvent.keyboard('{ArrowLeft}');
        await expect.poll(() => focused(el)).toBe(removeButtons(el)[1]);
        await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
        await expect.poll(() => focused(el)).toBe(removeButtons(el)[0]);
        expect(removeButtons(el).map((b) => b.tabIndex)).toEqual([0, -1]);
        await userEvent.keyboard('{ArrowRight}{ArrowRight}');
        await expect.poll(() => focused(el)).toBe(field(el));
    });

    it('removes a focused chip and keeps focus nearby', async () => {
        const { el } = await mount({ multiple: true, value: two });
        removeButtons(el)[0].focus();
        await userEvent.keyboard('{Delete}');
        expect(el.value).toEqual(['lock.front_door']);
        await expect.poll(() => focused(el)).toBe(removeButtons(el)[0]);
        await userEvent.keyboard('{Enter}');
        expect(el.value).toEqual([]);
        await expect.poll(() => focused(el)).toBe(field(el));
    });
});

describe('picker edge cases', () => {
    it('never takes away a selected id through "Use …"', async () => {
        const { el, changes } = await mount({ multiple: true, value: [] });
        await open(el);
        await userEvent.keyboard('zzz.custom{Enter}');
        await expect.poll(() => names(el)).toEqual([]);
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

    it('focuses the field, not a chip, on focus()', async () => {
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
