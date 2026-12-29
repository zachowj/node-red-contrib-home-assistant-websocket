import './NRSelect.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { NRSelect, NRSelectItem } from './NRSelect.js';

const fruit: NRSelectItem[] = [
    { value: 'apple', label: 'Apple' },
    { value: 'apricot', label: 'Apricot' },
    { value: 'banana', label: 'Banana' },
    { value: 'blueberry', label: 'Blueberry' },
    { value: 'cherry', label: 'Cherry' },
];

async function mount(props: Partial<NRSelect> = {}) {
    const el = document.createElement('ha-ws-select') as NRSelect;
    Object.assign(el, { items: fruit, value: 'banana' }, props);
    const changes: string[] = [];
    el.addEventListener('value-changed', (e) =>
        changes.push((e as CustomEvent<{ value: string }>).detail.value),
    );
    document.body.append(el);
    await el.updateComplete;
    return { el, changes };
}

const button = (el: NRSelect) => el.shadowRoot!.querySelector('button')!;
const options = (el: NRSelect) => [
    ...el.shadowRoot!.querySelectorAll<HTMLElement>('[role="option"]'),
];
const focused = (el: NRSelect) => el.shadowRoot!.activeElement;
const focusedText = (el: NRSelect) => focused(el)?.textContent?.trim();
const expanded = (el: NRSelect) => button(el).getAttribute('aria-expanded');

async function expectFocused(el: NRSelect, label: string) {
    await expect.poll(() => focusedText(el)).toBe(label);
    expect(focused(el)?.getAttribute('role')).toBe('option');
}

async function expectClosed(el: NRSelect) {
    await expect.poll(() => expanded(el)).toBe('false');
    await expect.poll(() => focused(el)).toBe(button(el));
    expect(el.shadowRoot!.querySelector(':popover-open')).toBeNull();
}

async function openWith(el: NRSelect, keys: string) {
    button(el).focus();
    await userEvent.keyboard(keys);
    await expect.poll(() => expanded(el)).toBe('true');
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-select button', () => {
    it('announces a listbox popup and shows the selected label', async () => {
        const { el, changes } = await mount({ label: 'Fruit' });
        expect(button(el).getAttribute('aria-haspopup')).toBe('listbox');
        expect(expanded(el)).toBe('false');
        expect(button(el).textContent?.trim()).toBe('Banana');
        expect(button(el).getAttribute('aria-label')).toBe('Fruit: Banana');
        expect(options(el)).toHaveLength(0);
        expect(changes).toEqual([]);
    });

    it('keeps a value that is not among the items', async () => {
        const { el, changes } = await mount({ value: 'kiwi' });
        expect(el.value).toBe('kiwi');
        expect(button(el).textContent?.trim()).toBe('kiwi');
        expect(changes).toEqual([]);
    });

    it('takes a value set before the element was upgraded', async () => {
        const el = document.createElement('div');
        el.innerHTML = '<x-late-select></x-late-select>';
        document.body.append(el);
        const late = el.firstElementChild as NRSelect;
        late.value = 'cherry';
        late.items = fruit;
        const { NRSelect } = await import('./NRSelect.js');
        customElements.define('x-late-select', class extends NRSelect {});
        await late.updateComplete;
        expect(late.value).toBe('cherry');
        expect(button(late).textContent?.trim()).toBe('Cherry');
    });

    it('shows only the icon of an item that has one, and keeps its name', async () => {
        const { el } = await mount({
            items: [
                { value: 'num', label: 'number', icon: '<svg></svg>' },
                // a CSS class icon can't render in the shadow root
                { value: 'tag', label: 'tag', icon: 'fa fa-tag' },
            ],
            value: 'num',
        });
        expect(button(el).querySelector('svg')).not.toBeNull();
        expect(button(el).textContent?.trim()).toBe('number');
        const name = button(el).querySelector<HTMLElement>('.sr-only')!;
        expect(name.getBoundingClientRect().width).toBeLessThanOrEqual(1);
        el.value = 'tag';
        await el.updateComplete;
        expect(button(el).querySelector('.nrwc-icon')).toBeNull();
        expect(button(el).textContent?.trim()).toBe('tag');
    });
});

describe('ha-ws-select button with show-label', () => {
    it('shows the label beside the icon', async () => {
        const { el } = await mount({
            items: [{ value: 'num', label: 'number', icon: '<svg></svg>' }],
            value: 'num',
            showLabel: true,
        });
        expect(button(el).querySelector('svg')).not.toBeNull();
        const label = button(el).querySelector<HTMLElement>('.text')!;
        expect(label.textContent?.trim()).toBe('number');
        expect(label.getBoundingClientRect().width).toBeGreaterThan(1);
    });
});

describe('ha-ws-select list icons', () => {
    it.each([true, false])(
        'aligns a row without an icon only with show-label: %s',
        async (showLabel) => {
            const { el } = await mount({
                items: [
                    { value: 'a', label: 'With', icon: '<svg></svg>' },
                    { value: 'b', label: 'Without' },
                ],
                value: 'a',
                showLabel,
            });
            await userEvent.click(button(el));
            const rows = () => [
                ...el.shadowRoot!.querySelectorAll('[role="option"]'),
            ];
            await expect.poll(() => rows().length).toBe(2);
            expect(rows()[1].querySelector('.nrwc-icon') !== null).toBe(
                showLabel,
            );
        },
    );
});

describe('ha-ws-select opening', () => {
    it.each(['{Enter}', ' ', '{ArrowDown}', '{ArrowUp}'])(
        'opens with %j and focuses the selected option',
        async (key) => {
            const { el, changes } = await mount();
            await openWith(el, key);
            await expectFocused(el, 'Banana');
            expect(button(el).getAttribute('aria-controls')).toBe(
                el.shadowRoot!.querySelector('[role="listbox"]')!.id,
            );
            expect(changes).toEqual([]);
        },
    );

    it('focuses the first option when the value is unknown', async () => {
        const { el } = await mount({ value: 'kiwi' });
        await openWith(el, '{ArrowDown}');
        await expectFocused(el, 'Apple');
        expect(el.value).toBe('kiwi');
    });

    it('opens and closes on click', async () => {
        const { el } = await mount();
        await userEvent.click(button(el));
        await expectFocused(el, 'Banana');
        await userEvent.click(button(el));
        await expectClosed(el);
        expect(el.opened).toBe(false);
    });

    it('does not open while disabled', async () => {
        const { el } = await mount({ disabled: true });
        expect(button(el).disabled).toBe(true);
    });

    it('leaves Ctrl+Enter to the editor', async () => {
        const { el } = await mount();
        let seen = 0;
        document.body.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.ctrlKey) seen++;
        });
        button(el).focus();
        await userEvent.keyboard('{Control>}{Enter}{/Control}');
        expect(seen).toBe(1);
        expect(expanded(el)).toBe('false');
    });
});

describe('ha-ws-select keys inside the list', () => {
    it('moves with arrows, Home and End', async () => {
        const { el } = await mount();
        await openWith(el, '{Enter}');
        await expectFocused(el, 'Banana');
        await userEvent.keyboard('{ArrowDown}');
        await expectFocused(el, 'Blueberry');
        await userEvent.keyboard('{Home}');
        await expectFocused(el, 'Apple');
        await userEvent.keyboard('{End}');
        await expectFocused(el, 'Cherry');
        expect(el.value).toBe('banana');
    });

    it.each(['{Enter}', ' '])(
        'selects with %j, closes and returns focus',
        async (key) => {
            const { el, changes } = await mount();
            await openWith(el, '{Enter}');
            await expectFocused(el, 'Banana');
            await userEvent.keyboard('{End}');
            await expectFocused(el, 'Cherry');
            await userEvent.keyboard(key);
            await expectClosed(el);
            expect(el.value).toBe('cherry');
            expect(button(el).textContent?.trim()).toBe('Cherry');
            expect(changes).toEqual(['cherry']);
        },
    );

    it('fires nothing when the selected option is picked again', async () => {
        const { el, changes } = await mount();
        await openWith(el, '{Enter}');
        await expectFocused(el, 'Banana');
        await userEvent.keyboard('{Enter}');
        await expectClosed(el);
        expect(changes).toEqual([]);
    });

    it('selects a clicked option', async () => {
        const { el, changes } = await mount();
        await userEvent.click(button(el));
        await expectFocused(el, 'Banana');
        await userEvent.click(options(el)[0]);
        await expectClosed(el);
        expect(changes).toEqual(['apple']);
    });

    it.each(['{Escape}', '{Tab}', '{Shift>}{Tab}{/Shift}'])(
        'closes on %s without changing the value, focus back on the button',
        async (key) => {
            const { el, changes } = await mount();
            await openWith(el, '{Enter}');
            await expectFocused(el, 'Banana');
            await userEvent.keyboard('{ArrowDown}');
            await userEvent.keyboard(key);
            await expectClosed(el);
            expect(el.value).toBe('banana');
            expect(changes).toEqual([]);
        },
    );

    it('keeps Escape from the editor only while open', async () => {
        const { el } = await mount();
        let seen = 0;
        document.body.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') seen++;
        });
        await openWith(el, '{Enter}');
        await expectFocused(el, 'Banana');
        await userEvent.keyboard('{Escape}');
        await expectClosed(el);
        expect(seen).toBe(0);
        await userEvent.keyboard('{Escape}');
        expect(seen).toBe(1);
    });

    it('jumps by typing', async () => {
        const { el } = await mount({ value: 'apple' });
        await openWith(el, '{Enter}');
        await expectFocused(el, 'Apple');
        await userEvent.keyboard('bl');
        await expectFocused(el, 'Blueberry');
        expect(el.value).toBe('apple');
    });
});

describe('ha-ws-select popup', () => {
    it('stays at its button when the items change while open', async () => {
        const { el } = await mount();
        await openWith(el, '{Enter}');
        await expectFocused(el, 'Banana');
        const popup = el.shadowRoot!.querySelector<HTMLElement>(
            'ha-ws-anchored-popover',
        )!;
        const gap = () =>
            popup.getBoundingClientRect().top -
            button(el).getBoundingClientRect().bottom;
        const left = () => popup.getBoundingClientRect().left;
        const before = { gap: gap(), left: left() };
        el.items = [...fruit, { value: 'long', label: 'A much longer label' }];
        await el.updateComplete;
        await expect.poll(() => options(el).length).toBe(6);
        expect(gap()).toBeCloseTo(before.gap, 0);
        expect(left()).toBeCloseTo(before.left, 0);
    });
});

describe('ha-ws-select tooltip', () => {
    const value = (el: NRSelect) =>
        el.shadowRoot!.querySelector<HTMLElement>('.value')!;
    const long = 'a label far too long to fit in a narrow select';

    async function hover(label: string, width: string) {
        const { el } = await mount({ items: [{ value: 'a', label }] });
        el.value = 'a';
        el.style.width = width;
        await el.updateComplete;
        await userEvent.hover(value(el));
        return value(el);
    }

    it('names a label that is cut off', async () => {
        expect((await hover(long, '80px')).title).toBe(long);
    });

    it('has none for a label that fits', async () => {
        expect((await hover('short', '300px')).title).toBe('');
    });
});
