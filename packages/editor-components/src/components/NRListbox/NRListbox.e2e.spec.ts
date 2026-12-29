import './NRListbox.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { ListboxItem, NRListbox } from './NRListbox.js';

function makeItems(count: number): ListboxItem[] {
    return Array.from({ length: count }, (_, i) => ({
        value: `sensor.item_${i}`,
        label: `Item ${i}`,
    }));
}

async function mount(
    items: ListboxItem[],
    props: Partial<NRListbox> = {},
): Promise<NRListbox> {
    const el = document.createElement('ha-ws-listbox') as NRListbox;
    el.items = items;
    Object.assign(el, props);
    document.body.append(el);
    // the first render can take more frames than settle() waits for
    await expect.poll(() => options(el).length).toBeGreaterThan(0);
    await settle(el);
    return el;
}

async function settle(el: NRListbox): Promise<void> {
    await el.updateComplete;
    // the virtualizer lays out and renders over the following frames
    for (let i = 0; i < 6; i++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    await el.updateComplete;
}

const options = (el: NRListbox) => [
    ...el.querySelectorAll<HTMLElement>('[role="option"]'),
];
const scroller = (el: NRListbox) =>
    el.querySelector<HTMLElement>('[role="listbox"]')!;

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-listbox semantics', () => {
    it('renders role=listbox with option rows carrying position info', async () => {
        const el = await mount(makeItems(1500), { label: 'Entities' });
        expect(scroller(el).getAttribute('aria-label')).toBe('Entities');
        const rows = options(el);
        expect(rows.length).toBeGreaterThan(0);
        expect(rows[0].getAttribute('aria-posinset')).toBe('1');
        expect(rows[0].getAttribute('aria-setsize')).toBe('1500');
        expect(rows[1].getAttribute('aria-posinset')).toBe('2');
    });

    it('marks only the selected value aria-selected=true', async () => {
        const el = await mount(makeItems(10), { value: 'sensor.item_2' });
        const selected = options(el).filter(
            (o) => o.getAttribute('aria-selected') === 'true',
        );
        expect(selected.map((o) => o.textContent?.trim())).toEqual(['Item 2']);
        expect(options(el)[0].getAttribute('aria-selected')).toBe('false');
    });
});

describe('ha-ws-listbox icons', () => {
    const textStart = (row: HTMLElement) => {
        const range = document.createRange();
        range.selectNode(
            [...row.childNodes].find(
                (node) =>
                    node.nodeType === Node.TEXT_NODE &&
                    node.textContent?.trim(),
            )!,
        );
        return range.getBoundingClientRect().left;
    };

    async function textStarts(alignIcons: boolean) {
        const el = await mount(
            [
                { value: 'a', label: 'With', icon: '<svg></svg>' },
                { value: 'b', label: 'Without' },
            ],
            { alignIcons },
        );
        return options(el).map(textStart);
    }

    it('lines up a row without an icon with `alignIcons`', async () => {
        const [withIcon, without] = await textStarts(true);
        expect(without).toBe(withIcon);
    });

    it('does not indent a row without an icon by default', async () => {
        const [withIcon, without] = await textStarts(false);
        expect(without).toBeLessThan(withIcon);
    });
});

describe('ha-ws-listbox hover text', () => {
    it('gives both lines of a two-line row in full', async () => {
        const el = await mount(
            [
                { value: 'a', label: 'Name', description: 'sensor.a' },
                { value: 'b', label: 'Alone' },
            ],
            { twoLine: true },
        );
        expect(options(el).map((o) => o.title)).toEqual([
            'Name\nsensor.a',
            'Alone',
        ]);
    });

    it('gives none on a one-line row', async () => {
        const el = await mount(makeItems(1));
        expect(options(el)[0].hasAttribute('title')).toBe(false);
    });
});

describe('ha-ws-listbox virtualization', () => {
    it('renders only a window of 1500 items', async () => {
        const el = await mount(makeItems(1500));
        expect(options(el).length).toBeLessThan(100);
    });

    it('reaches the last item by scrolling and keeps correct posinset', async () => {
        const el = await mount(makeItems(1500));
        el.activateLast();
        await settle(el);
        const last = options(el).find(
            (o) => o.getAttribute('aria-posinset') === '1500',
        );
        expect(last?.textContent?.trim()).toBe('Item 1499');
    });
});

describe('ha-ws-listbox virtual focus', () => {
    it('exposes the active option id for aria-activedescendant', async () => {
        const el = await mount(makeItems(1500), { virtualFocus: true });
        expect(el.activeDescendantId).toBeNull();
        el.moveActive(1);
        await settle(el);
        const id = el.activeDescendantId!;
        expect(id).toBeTruthy();
        const row = document.getElementById(id)!;
        expect(row.textContent?.trim()).toBe('Item 0');
        expect(row.getAttribute('role')).toBe('option');
    });

    it('leaves neither the list nor its options in the Tab order', async () => {
        const before = document.createElement('input');
        const after = document.createElement('input');
        document.body.append(before);
        const el = await mount(makeItems(200), { virtualFocus: true });
        document.body.append(after);
        before.focus();
        await userEvent.tab();
        expect(document.activeElement).toBe(after);
        expect(options(el).every((o) => !o.hasAttribute('tabindex'))).toBe(
            true,
        );
    });

    it('keeps focus in the input on a press anywhere in the list', async () => {
        const input = document.createElement('input');
        document.body.append(input);
        const el = await mount(makeItems(200), { virtualFocus: true });
        input.focus();
        await userEvent.click(scroller(el), {
            position: { x: 100, y: 100 },
        });
        expect(document.activeElement).toBe(input);
    });

    it('moves the active option and scrolls it into view without scrollIntoView', async () => {
        const el = await mount(makeItems(1500), { virtualFocus: true });
        const original = HTMLElement.prototype.scrollIntoView;
        let called = 0;
        HTMLElement.prototype.scrollIntoView = () => {
            called++;
        };
        try {
            for (let i = 0; i < 60; i++) el.moveActive(1);
            await settle(el);
            const row = document.getElementById(el.activeDescendantId!)!;
            const box = scroller(el).getBoundingClientRect();
            const r = row.getBoundingClientRect();
            expect(el.activeIndex).toBe(59);
            expect(r.top).toBeGreaterThanOrEqual(box.top - 1);
            expect(r.bottom).toBeLessThanOrEqual(box.bottom + 1);
            expect(called).toBe(0);
        } finally {
            HTMLElement.prototype.scrollIntoView = original;
        }
    });

    it('selects the active option and emits option-select', async () => {
        const el = await mount(makeItems(50), { virtualFocus: true });
        const got = recordSelections(el);
        el.moveActive(1);
        el.moveActive(1);
        el.selectActive();
        expect(got).toEqual([{ value: 'sensor.item_1', index: 1 }]);
        expect(el.value).toBe('sensor.item_1');
    });

    it('skips disabled items', async () => {
        const items = makeItems(5);
        items[1].disabled = true;
        const el = await mount(items, { virtualFocus: true });
        el.moveActive(1);
        el.moveActive(1);
        expect(el.activeIndex).toBe(2);
    });
});

describe('ha-ws-listbox roving tabindex', () => {
    it('gives tabindex 0 to the active option and -1 to the rest', async () => {
        const el = await mount(makeItems(20));
        const tabbable = options(el).filter(
            (o) => o.getAttribute('tabindex') === '0',
        );
        expect(tabbable.length).toBe(1);
        expect(
            options(el)
                .filter((o) => o !== tabbable[0])
                .every((o) => o.getAttribute('tabindex') === '-1'),
        ).toBe(true);
    });

    it('moves focus with arrow keys and selects with Enter', async () => {
        const el = await mount(makeItems(1500));
        options(el)[0].focus();
        const key = async (k: string) => {
            document.activeElement!.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: k,
                    bubbles: true,
                    composed: true,
                }),
            );
            await settle(el);
        };
        await key('ArrowDown');
        await key('ArrowDown');
        expect(document.activeElement?.textContent?.trim()).toBe('Item 2');
        await key('End');
        expect(document.activeElement?.textContent?.trim()).toBe('Item 1499');
        const got = recordSelections(el);
        await key('Enter');
        expect(got).toEqual([{ value: 'sensor.item_1499', index: 1499 }]);
    });
});

describe('ha-ws-listbox pointer', () => {
    it('prevents default on mousedown so focus stays put', async () => {
        const input = document.createElement('input');
        document.body.append(input);
        const el = await mount(makeItems(20), { virtualFocus: true });
        input.focus();
        const ev = new MouseEvent('mousedown', {
            bubbles: true,
            cancelable: true,
        });
        options(el)[3].dispatchEvent(ev);
        expect(ev.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(input);
    });

    it('selects an option on click', async () => {
        const el = await mount(makeItems(20), { virtualFocus: true });
        const got = recordSelections(el);
        options(el)[4].click();
        expect(got).toEqual([{ value: 'sensor.item_4', index: 4 }]);
    });
});

// what a wheel does: the input event, then the scroll
function userScroll(el: NRListbox, top: number): void {
    scroller(el).dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
    scroller(el).scrollTop = top;
}

const tabStops = (el: NRListbox) =>
    options(el).filter((o) => o.getAttribute('tabindex') === '0');

const tabStopTexts = (el: NRListbox) =>
    tabStops(el).map((o) => o.textContent?.trim());

function recordSelections(el: NRListbox): unknown[] {
    const got: unknown[] = [];
    el.addEventListener('option-select', (e) =>
        got.push((e as CustomEvent).detail),
    );
    return got;
}

const focusedText = () => document.activeElement?.textContent?.trim();

function isInView(el: NRListbox, row: HTMLElement): boolean {
    const box = scroller(el).getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
}

describe('ha-ws-listbox reachability', () => {
    it('opens with a far-down selection in view and as the tab stop', async () => {
        const el = await mount(makeItems(1500), {
            value: 'sensor.item_1200',
        });
        await expect.poll(() => tabStopTexts(el)).toEqual(['Item 1200']);
        await expect.poll(() => isInView(el, tabStops(el)[0])).toBe(true);
    });

    it('is entered by Tab at the active option after being scrolled away', async () => {
        const input = document.createElement('input');
        document.body.append(input);
        const el = await mount(makeItems(1500));
        userScroll(el, 20000);
        await expect.poll(() => tabStops(el).length).toBe(0);
        input.focus();
        await userEvent.tab();
        await expect.poll(focusedText).toBe('Item 0');
    });

    it('keeps focus when the focused row is scrolled away', async () => {
        const el = await mount(makeItems(1500));
        // WebKit performs a plain focus()'s scroll late, undoing userScroll
        options(el)[0].focus({ preventScroll: true });
        userScroll(el, 20000);
        await expect.poll(() => tabStops(el).length).toBe(0);
        expect(document.activeElement).toBe(scroller(el));
        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(focusedText).toBe('Item 1');
    });
});

describe('ha-ws-listbox changing items', () => {
    const activeText = (el: NRListbox) =>
        document
            .getElementById(el.activeDescendantId ?? '')
            ?.textContent?.trim();

    it('keeps the same option active, or none, when the owner filters', async () => {
        const items = makeItems(1500);
        const el = await mount(items, { virtualFocus: true });
        for (let i = 0; i < 4; i++) el.moveActive(1);
        el.items = items.filter((_, i) => i % 3 === 0); // 0, 3, 6…
        await settle(el);
        expect(activeText(el)).toBe('Item 3');
        el.items = items.slice(100, 110);
        await settle(el);
        expect(el.activeDescendantId).toBeNull();
        expect(el.activeIndex).toBe(-1);
    });

    it('lets the owner activate a new item right after filtering', async () => {
        const items = makeItems(1500);
        const el = await mount(items, { virtualFocus: true });
        el.moveActive(1);
        el.items = items.slice(100, 110);
        el.activateFirst();
        await settle(el);
        expect(activeText(el)).toBe('Item 100');
    });

    it('keeps one tab stop when roving and the active item is removed', async () => {
        const items = makeItems(30);
        const el = await mount(items, { value: 'sensor.item_20' });
        el.items = items.slice(0, 5);
        await settle(el);
        await expect.poll(() => tabStopTexts(el)).toEqual(['Item 0']);
    });

    it('moves the tab stop to a value set by the owner', async () => {
        const el = await mount(makeItems(1500));
        el.value = 'sensor.item_900';
        await expect.poll(() => tabStopTexts(el)).toEqual(['Item 900']);
    });
});

describe('ha-ws-listbox inside an editor tray', () => {
    it('does not scroll its ancestors when focus moves', async () => {
        const tray = document.createElement('div');
        tray.style.cssText = 'height:100px;overflow:auto;';
        document.body.append(tray);
        const el = await mount(makeItems(50));
        tray.append(el);
        await settle(el);
        options(el)[0].focus({ preventScroll: true });
        for (let i = 0; i < 6; i++) await userEvent.keyboard('{ArrowDown}');
        await expect.poll(focusedText).toBe('Item 6');
        expect(tray.scrollTop).toBe(0);
    });

    it('leaves modified keys to the editor', async () => {
        const el = await mount(makeItems(5));
        const got: unknown[] = [];
        el.addEventListener('option-select', (e) => got.push(e));
        options(el)[0].focus();
        for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
            const ev = new KeyboardEvent('keydown', {
                key: 'Enter',
                bubbles: true,
                cancelable: true,
                [modifier]: true,
            });
            options(el)[0].dispatchEvent(ev);
            expect(ev.defaultPrevented).toBe(false);
        }
        expect(got).toEqual([]);
    });
});

describe('ha-ws-listbox clicked option', () => {
    it('becomes the active descendant', async () => {
        const el = await mount(makeItems(20), { virtualFocus: true });
        options(el)[4].click();
        expect(el.activeIndex).toBe(4);
    });

    it('takes focus along when the list already has it', async () => {
        const el = await mount(makeItems(20));
        options(el)[0].focus();
        await userEvent.click(options(el)[4]);
        await expect.poll(focusedText).toBe('Item 4');
        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(focusedText).toBe('Item 5');
    });
});

describe('ha-ws-listbox size', () => {
    it('is only as tall as a short list needs', async () => {
        const el = await mount(makeItems(3));
        await expect.poll(() => scroller(el).offsetHeight).toBe(3 * 28);
    });

    it('takes its row height from rowHeight', async () => {
        const el = await mount(makeItems(3), { rowHeight: 40 });
        await expect.poll(() => scroller(el).offsetHeight).toBe(3 * 40);
        expect(options(el).map((o) => o.offsetHeight)).toEqual([40, 40, 40]);
    });
});

describe('ha-ws-listbox filtering and showing', () => {
    it('keeps focus in the list when the focused option is filtered out', async () => {
        const items = makeItems(1500);
        const el = await mount(items);
        options(el)[2].focus();
        el.items = items.slice(100, 110);
        await expect.poll(focusedText).toBe('Item 100');
        expect(el.contains(document.activeElement)).toBe(true);
    });

    it('scrolls a kept active option back into view', async () => {
        const items = makeItems(1500);
        const el = await mount(items.slice(1000), { virtualFocus: true });
        el.moveActive(1);
        // let that move's own scrolling finish
        await settle(el);
        el.items = items;
        await expect
            .poll(() => {
                const row = document.getElementById(el.activeDescendantId!);
                return !!row && isInView(el, row);
            })
            .toBe(true);
    });

    it('shows a selection that was made while hidden', async () => {
        const popover = document.createElement('div');
        popover.style.display = 'none';
        document.body.append(popover);
        const el = await mount(makeItems(1500));
        popover.append(el);
        el.value = 'sensor.item_900';
        // outlast the reveal's own retries
        for (let i = 0; i < 5; i++) await settle(el);
        popover.style.display = 'block';
        await expect.poll(() => tabStopTexts(el)).toEqual(['Item 900']);
        await expect.poll(() => isInView(el, tabStops(el)[0])).toBe(true);
    });

    it('gives way when the user scrolls while it is still catching up', async () => {
        const el = await mount(makeItems(1500));
        el.value = 'sensor.item_1200';
        await el.updateComplete;
        userScroll(el, 0);
        await settle(el);
        expect(scroller(el).scrollTop).toBe(0);
    });

    it('never reuses an option id for another item', async () => {
        const items = makeItems(20);
        const el = await mount(items, { virtualFocus: true });
        el.activateFirst();
        const first = el.activeDescendantId;
        el.items = items.slice(5);
        el.activateFirst();
        expect(el.activeDescendantId).not.toBe(first);
    });

    it('gives an owner the id to point aria-controls at', async () => {
        const el = await mount(makeItems(5), { virtualFocus: true });
        expect(document.getElementById(el.listboxId)).toBe(scroller(el));
    });

    it('goes to the last option on ArrowUp with none active', async () => {
        const el = await mount(makeItems(20), { virtualFocus: true });
        el.moveActive(-1);
        expect(el.activeIndex).toBe(19);
    });
});

describe('ha-ws-listbox type-ahead', () => {
    const fruit: ListboxItem[] = [
        'Apple',
        'Apricot',
        'Banana',
        'Blueberry',
        'Big apple',
    ].map((label) => ({ value: label.toLowerCase(), label }));

    const focusedText = () => document.activeElement?.textContent?.trim();
    const wait = (ms: number) =>
        new Promise((resolve) => setTimeout(resolve, ms));

    async function focusFirst(items = fruit) {
        const el = await mount(items);
        options(el)[0].focus();
        return el;
    }

    it('cycles through matches when one letter repeats', async () => {
        await focusFirst();
        await userEvent.keyboard('a');
        await expect.poll(focusedText).toBe('Apricot');
        await userEvent.keyboard('a');
        await expect.poll(focusedText).toBe('Apple');
    });

    it('narrows while typing within 500 ms, space included', async () => {
        const el = await focusFirst();
        await userEvent.keyboard('big a');
        await expect.poll(focusedText).toBe('Big apple');
        expect(el.value).toBe('');
    });

    it('starts over after 500 ms', async () => {
        await focusFirst();
        await userEvent.keyboard('b');
        await expect.poll(focusedText).toBe('Banana');
        await wait(600);
        await userEvent.keyboard('a');
        await expect.poll(focusedText).toBe('Apple');
    });

    it('skips disabled items and reaches unrendered ones', async () => {
        const items = makeItems(1500);
        items[1].disabled = true;
        items[1400] = { value: 'zebra', label: 'Zebra' };
        await focusFirst(items);
        await userEvent.keyboard('z');
        await expect.poll(focusedText).toBe('Zebra');
    });
});

describe('ha-ws-listbox options and selection', () => {
    it('shows a description under the label', async () => {
        const el = await mount(
            [{ value: 'a', label: 'Kitchen', description: 'light.kitchen' }],
            { rowHeight: 40, twoLine: true },
        );
        const [option] = options(el);
        const label = option.querySelector('.nrwc-label')!;
        const description = option.querySelector('.nrwc-description')!;
        expect(label.textContent).toBe('Kitchen');
        expect(description.textContent).toBe('light.kitchen');
        expect(description.getBoundingClientRect().top).toBeGreaterThanOrEqual(
            label.getBoundingClientRect().bottom - 1,
        );
    });

    it('marks several values selected when multi-selectable', async () => {
        const el = await mount(makeItems(5), {
            selectedValues: ['sensor.item_1', 'sensor.item_3'],
        });
        expect(scroller(el).getAttribute('aria-multiselectable')).toBe('true');
        const selected = () =>
            options(el)
                .filter((o) => o.getAttribute('aria-selected') === 'true')
                .map((o) => o.textContent?.trim());
        expect(selected()).toEqual(['Item 1', 'Item 3']);
        el.selectedValues = ['sensor.item_0'];
        await settle(el);
        expect(selected()).toEqual(['Item 0']);
    });

    it('is not multi-selectable by default', async () => {
        const el = await mount(makeItems(3));
        expect(scroller(el).hasAttribute('aria-multiselectable')).toBe(false);
    });

    it('moves by several enabled items at once, clamped', async () => {
        const el = await mount(makeItems(30), { virtualFocus: true });
        el.activeIndex = 25;
        el.moveActive(10);
        expect(el.activeIndex).toBe(29);
        el.activeIndex = 0;
        el.moveActive(10);
        expect(el.activeIndex).toBe(10);
        el.moveActive(-10);
        el.moveActive(-10);
        expect(el.activeIndex).toBe(0);
    });
});

describe('ha-ws-listbox with changing items', () => {
    it('survives the list shrinking at any moment', async () => {
        const errors: unknown[] = [];
        // without an `error` it is the ResizeObserver loop notice, not a throw
        const onError = (e: ErrorEvent) => e.error && errors.push(e.error);
        const onRejection = (e: PromiseRejectionEvent) => errors.push(e.reason);
        window.addEventListener('error', onError);
        window.addEventListener('unhandledrejection', onRejection);
        const el = await mount(makeItems(50));
        for (let i = 0; i < 20; i++) {
            el.items = makeItems(i % 2 ? 1 : 50);
            el.activateLast();
            for (let f = 0; f < i % 5; f++) {
                await new Promise((resolve) => requestAnimationFrame(resolve));
            }
        }
        await settle(el);
        window.removeEventListener('error', onError);
        window.removeEventListener('unhandledrejection', onRejection);
        expect(errors).toEqual([]);
    });
});

describe('ha-ws-listbox in a page with a tall line height', () => {
    // the virtualizer's hidden end marker inherits it
    it('does not scroll a list short enough to fit', async () => {
        document.body.style.lineHeight = '20px';
        try {
            const list = scroller(await mount(makeItems(2)));
            expect(list.scrollHeight).toBe(list.clientHeight);
        } finally {
            document.body.style.lineHeight = '';
        }
    });
});
