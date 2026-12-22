import './NREditableList.js';

import { html } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { commands, userEvent } from 'vitest/browser';

import type { NREditableList } from './NREditableList.js';

declare module 'vitest/browser' {
    interface BrowserCommands {
        dragSlowly: (
            from: string,
            to: string,
            options?: { steps?: number },
        ) => Promise<void>;
    }
}

interface Fixture {
    list: NREditableList<string>;
    changes: string[][];
}

async function mount(items = ['a', 'b', 'c']): Promise<Fixture> {
    const list = document.createElement(
        'ha-ws-editable-list',
    ) as NREditableList<string>;
    list.sortable = true;
    list.renderItem = (item, _index, update) =>
        html`<input
            aria-label="Item"
            .value=${item}
            @change=${(e: Event) =>
                update((e.target as HTMLInputElement).value)}
        />`;
    const fx: Fixture = { list, changes: [] };
    list.addEventListener('change', (e) =>
        fx.changes.push((e as CustomEvent).detail.value),
    );
    document.body.append(list);
    list.value = items;
    await list.updateComplete;
    return fx;
}

const all = <T extends HTMLElement = HTMLElement>(
    fx: Fixture,
    selector: string,
) => [...fx.list.shadowRoot!.querySelectorAll<T>(selector)];

const shown = (fx: Fixture) =>
    all<HTMLInputElement>(fx, 'input').map((i) => i.value);

const focused = (fx: Fixture) => fx.list.shadowRoot!.activeElement;

const announced = (fx: Fixture) =>
    all(fx, '[role="status"]')[0].textContent!.trim();

async function press(fx: Fixture, keys: string) {
    await userEvent.keyboard(keys);
    await fx.list.updateComplete;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-editable-list keyboard', () => {
    it('moves a row with Alt+Down and Alt+Up, keeping focus and announcing', async () => {
        const fx = await mount();
        const first = all<HTMLInputElement>(fx, 'input')[0];
        all(fx, '.handle')[0].focus();

        await press(fx, '{Alt>}{ArrowDown}{/Alt}');

        expect(shown(fx)).toEqual(['b', 'a', 'c']);
        expect(focused(fx)).toBe(all(fx, '.handle')[1]);
        expect(announced(fx)).toBe('Moved to position 2 of 3');
        // the row moved; it wasn't rebuilt
        expect(all(fx, 'input')[1]).toBe(first);

        await press(fx, '{Alt>}{ArrowUp}{/Alt}');

        expect(shown(fx)).toEqual(['a', 'b', 'c']);
        expect(focused(fx)).toBe(all(fx, '.handle')[0]);
        expect(announced(fx)).toBe('Moved to position 1 of 3');
        expect(fx.changes).toEqual([
            ['b', 'a', 'c'],
            ['a', 'b', 'c'],
        ]);
    });

    it('announces a move again when it reads the same as the last', async () => {
        const fx = await mount(['a', 'b']);
        const region = all(fx, '[role="status"]')[0];
        all(fx, '.handle')[0].focus();
        await press(fx, '{Alt>}{ArrowDown}{/Alt}');
        const first = region.textContent;

        // the other row, to the same position
        all(fx, '.handle')[0].focus();
        await press(fx, '{Alt>}{ArrowDown}{/Alt}');

        expect(announced(fx)).toBe('Moved to position 2 of 2');
        expect(region.textContent).not.toBe(first);
    });

    it('does nothing past either end or without Alt', async () => {
        const fx = await mount(['a', 'b']);
        all(fx, '.handle')[0].focus();

        await press(fx, '{Alt>}{ArrowUp}{/Alt}');
        await press(fx, '{ArrowDown}');
        all(fx, '.handle')[1].focus();
        await press(fx, '{Alt>}{ArrowDown}{/Alt}');

        expect(shown(fx)).toEqual(['a', 'b']);
        expect(fx.changes).toEqual([]);
    });

    it('keeps focus in the list after removing a row', async () => {
        const fx = await mount(['a', 'b']);
        all(fx, '.remove')[0].focus();

        await press(fx, '{Enter}');

        expect(shown(fx)).toEqual(['b']);
        expect(focused(fx)).toBe(all(fx, '.remove')[0]);

        await press(fx, '{Enter}');

        expect(shown(fx)).toEqual([]);
        expect(focused(fx)).toBe(all(fx, '.add')[0]);
    });

    it('has no handles unless sortable', async () => {
        const fx = await mount();
        fx.list.sortable = false;
        await fx.list.updateComplete;

        expect(all(fx, '.handle')).toEqual([]);
    });
});

describe('ha-ws-editable-list drag', () => {
    const drag = async (fx: Fixture, from: number, to: number) => {
        const list = 'ha-ws-editable-list';
        await commands.dragSlowly(
            `${list} .handle >> nth=${from}`,
            `${list} .row >> nth=${to}`,
        );
        await fx.list.updateComplete;
    };

    it('moves a row by its handle and fires one change', async () => {
        const fx = await mount();
        const [a, b] = all(fx, '.row');

        await drag(fx, 0, 2);

        await expect.poll(() => shown(fx)).toEqual(['b', 'c', 'a']);
        expect(fx.list.value).toEqual(['b', 'c', 'a']);
        expect(fx.changes).toEqual([['b', 'c', 'a']]);
        expect(all(fx, '.row')).toHaveLength(3);
        // only the moved row is rebuilt
        expect(all(fx, '.row')[0]).toBe(b);
        expect(all(fx, '.row')[2]).not.toBe(a);
    });

    it('stays in step with its data over several drags and a removal', async () => {
        const fx = await mount();

        await drag(fx, 2, 0);
        await expect.poll(() => shown(fx)).toEqual(['c', 'a', 'b']);
        await drag(fx, 0, 1);
        await expect.poll(() => shown(fx)).toEqual(['a', 'c', 'b']);
        await userEvent.click(all(fx, '.remove')[1]);
        await fx.list.updateComplete;

        expect(shown(fx)).toEqual(['a', 'b']);
        expect(all(fx, '.row')).toHaveLength(2);
        expect(fx.list.value).toEqual(['a', 'b']);
    });
});

describe('ha-ws-editable-list events and slot', () => {
    it('lets only its own change out', async () => {
        const fx = await mount(['a']);
        const outside: unknown[] = [];
        document.body.addEventListener('change', (e) =>
            outside.push((e as CustomEvent).detail?.value),
        );

        await userEvent.fill(all(fx, 'input')[0], 'z');
        await userEvent.tab();

        expect(outside).toEqual([['z']]);
    });

    it('keeps a row control’s value-changed inside', async () => {
        const fx = await mount(['a']);
        let outside = 0;
        document.body.addEventListener('value-changed', () => outside++);

        all(fx, 'input')[0].dispatchEvent(
            new CustomEvent('value-changed', {
                bubbles: true,
                composed: true,
            }),
        );

        expect(outside).toBe(0);
    });

    it('is not confused by row content that uses its class names', async () => {
        const fx = await mount(['a', 'b']);
        fx.list.renderItem = (item) =>
            html`<button type="button" class="remove">${item}</button>`;
        await fx.list.updateComplete;
        const own = () => all(fx, 'ol > .row > .remove');
        own()[0].focus();

        await press(fx, '{Enter}');

        expect(focused(fx)).toBe(own()[0]);
    });

    it('shows header buttons beside the label and names the list by it', async () => {
        const fx = await mount();
        const button = document.createElement('button');
        button.slot = 'header';
        button.textContent = 'Refresh';
        fx.list.append(button);
        fx.list.label = 'Tags';
        await fx.list.updateComplete;

        const list = all(fx, 'ol')[0];
        const title = fx.list.shadowRoot!.getElementById(
            list.getAttribute('aria-labelledby')!,
        )!;
        expect(title.textContent).toBe('Tags');
        const b = button.getBoundingClientRect();
        expect(b.width).toBeGreaterThan(0);
        expect(b.bottom).toBeLessThanOrEqual(list.getBoundingClientRect().top);
    });
});

describe('ha-ws-editable-list add menu', () => {
    async function mountMenu(items = [{ value: 'a', label: 'Kind A' }]) {
        const fx = await mount([]);
        fx.list.addMenu = {
            label: 'Add thing',
            emptyTitle: 'Nothing to add',
            items: [...items, { value: 'b', label: 'Kind B' }],
            createItem: (value) => `${value}:`,
        };
        fx.list.focusNewRow = false;
        await fx.list.updateComplete;
        return fx;
    }

    const trigger = (fx: Fixture) => all<HTMLButtonElement>(fx, '.menu-add')[0];
    const menuItems = (fx: Fixture) =>
        [...fx.list.shadowRoot!.querySelectorAll('ha-ws-menu')].flatMap((m) => [
            ...m.shadowRoot!.querySelectorAll<HTMLElement>('[role="menuitem"]'),
        ]);

    it('opens a menu from one button and adds the chosen kind, focusing its row', async () => {
        const fx = await mountMenu();
        expect(all(fx, 'button.add')).toHaveLength(1);

        await userEvent.click(trigger(fx));
        await fx.list.updateComplete;
        expect(menuItems(fx).map((i) => i.textContent?.trim())).toEqual([
            'Kind A',
            'Kind B',
        ]);

        await userEvent.click(menuItems(fx)[1]);

        await vi.waitFor(() => expect(focused(fx)).toBe(all(fx, 'input')[0]));
        expect(fx.changes).toEqual([['b:']]);
    });

    it('shows the focus ring on a new row whose control is a button, after a click', async () => {
        const fx = await mountMenu();
        // a picker's field is a button: only `:focus-visible` styles it
        fx.list.renderItem = () => html`<button type="button">Pick</button>`;
        await fx.list.updateComplete;

        await userEvent.click(trigger(fx));
        await fx.list.updateComplete;
        await userEvent.click(menuItems(fx)[0]);

        await vi.waitFor(() =>
            expect(
                fx.list
                    .shadowRoot!.querySelector('.content button')!
                    .matches(':focus-visible'),
            ).toBe(true),
        );
    });

    it('adds from the keyboard and offers the same kind again', async () => {
        const fx = await mountMenu();
        trigger(fx).focus();

        for (let i = 0; i < 2; i++) {
            await press(fx, '{Enter}');
            await fx.list.updateComplete;
            await press(fx, '{Enter}');
            await vi.waitFor(() => expect(fx.changes).toHaveLength(i + 1));
            trigger(fx).focus();
        }

        expect(fx.changes.at(-1)).toEqual(['a:', 'a:']);
    });

    it('returns focus to the button on Escape without adding', async () => {
        const fx = await mountMenu();
        await userEvent.click(trigger(fx));
        await fx.list.updateComplete;

        await press(fx, '{Escape}');

        await vi.waitFor(() => expect(focused(fx)).toBe(trigger(fx)));
        expect(fx.changes).toEqual([]);
        expect(menuItems(fx).some((i) => i.checkVisibility())).toBe(false);
        expect(trigger(fx).getAttribute('aria-expanded')).toBe('false');
    });

    it('disables the button, with its tooltip, when no kind is left', async () => {
        const fx = await mountMenu();
        fx.list.addMenu = { ...fx.list.addMenu!, items: [] };
        await fx.list.updateComplete;

        expect(trigger(fx).disabled).toBe(true);
        expect(trigger(fx).title).toBe('Nothing to add');
    });

    it('stays closed when the menu runs dry while open', async () => {
        const fx = await mountMenu();
        await userEvent.click(trigger(fx));
        await fx.list.updateComplete;

        fx.list.addMenu = { ...fx.list.addMenu!, items: [] };
        await fx.list.updateComplete;
        fx.list.addMenu = {
            ...fx.list.addMenu,
            items: [{ value: 'a', label: 'Kind A' }],
        };
        await fx.list.updateComplete;

        expect(fx.list.shadowRoot!.querySelector('ha-ws-menu')!.open).toBe(
            false,
        );
    });
});
