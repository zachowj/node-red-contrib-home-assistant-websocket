import './NRMenu.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { AnchoredPopover } from '../AnchoredPopover/AnchoredPopover.js';
import type { NRMenu } from './NRMenu.js';

const ITEMS = [
    { value: 'duplicate', label: 'Duplicate' },
    { value: 'copy', label: 'Copy' },
    { value: 'cut', label: 'Cut' },
    { value: 'delete', label: 'Delete', danger: true },
];

interface Fixture {
    trigger: HTMLButtonElement;
    menu: NRMenu;
    events: string[];
}

async function mount(): Promise<Fixture> {
    const trigger = document.createElement('button');
    trigger.textContent = 'More';
    const after = document.createElement('input');
    const menu = document.createElement('ha-ws-menu');
    menu.items = ITEMS;
    menu.anchor = trigger;
    document.body.append(trigger, menu, after);
    const fx: Fixture = { trigger, menu, events: [] };
    menu.addEventListener('menu-select', (e) =>
        fx.events.push(`select:${(e as CustomEvent).detail.value}`),
    );
    menu.addEventListener('popover-close', () => fx.events.push('close'));
    await menu.updateComplete;
    return fx;
}

async function open(fx: Fixture): Promise<void> {
    fx.trigger.focus();
    fx.menu.open = true;
    await fx.menu.updateComplete;
}

const items = (menu: NRMenu) => [
    ...menu.shadowRoot!.querySelectorAll<HTMLElement>('[role="menuitem"]'),
];

const focused = (menu: NRMenu) =>
    menu.shadowRoot!.activeElement?.textContent?.trim();

afterEach(() => {
    document.body.innerHTML = '';
    AnchoredPopover.forceFallback = false;
});

describe.each([
    ['css anchor positioning', false],
    ['js fallback', true],
])('ha-ws-menu (%s)', (_name, fallback) => {
    const setup = async () => {
        AnchoredPopover.forceFallback = fallback;
        const fx = await mount();
        await open(fx);
        return fx;
    };

    it('is a menu of menu items, named after its trigger', async () => {
        const fx = await setup();

        expect(fx.menu.getAttribute('role')).toBe('menu');
        expect(fx.menu.getAttribute('aria-label')).toBe('More');
        expect(items(fx.menu).map((i) => i.textContent!.trim())).toEqual([
            'Duplicate',
            'Copy',
            'Cut',
            'Delete',
        ]);
    });

    it("uses the trigger's aria-label for its name", async () => {
        AnchoredPopover.forceFallback = fallback;
        const fx = await mount();
        fx.trigger.setAttribute('aria-label', 'More options');
        await open(fx);

        expect(fx.menu.getAttribute('aria-label')).toBe('More options');
    });

    it('marks the trigger expanded and controlling it only while open', async () => {
        const fx = await setup();

        expect(fx.trigger.getAttribute('aria-haspopup')).toBe('menu');
        expect(fx.trigger.getAttribute('aria-expanded')).toBe('true');
        expect(fx.menu.id).not.toBe('');
        expect(fx.trigger.getAttribute('aria-controls')).toBe(fx.menu.id);

        fx.menu.open = false;
        await fx.menu.updateComplete;

        expect(fx.trigger.getAttribute('aria-expanded')).toBe('false');
        expect(fx.trigger.hasAttribute('aria-controls')).toBe(false);
    });

    it('hands the trigger state on when the anchor changes', async () => {
        const fx = await setup();
        const other = document.createElement('button');
        document.body.append(other);

        fx.menu.anchor = other;
        await fx.menu.updateComplete;

        expect(fx.trigger.getAttribute('aria-expanded')).toBe('false');
        expect(other.getAttribute('aria-expanded')).toBe('true');
    });

    it('focuses the first item on open', async () => {
        const fx = await setup();
        expect(focused(fx.menu)).toBe('Duplicate');
    });

    it('focuses the last item when asked to', async () => {
        AnchoredPopover.forceFallback = fallback;
        const fx = await mount();
        fx.menu.initialFocus = 'last';
        await open(fx);

        expect(focused(fx.menu)).toBe('Delete');
    });

    it('moves with the arrow keys, wrapping, and with Home and End', async () => {
        const fx = await setup();

        await userEvent.keyboard('{ArrowDown}');
        expect(focused(fx.menu)).toBe('Copy');
        await userEvent.keyboard('{End}');
        expect(focused(fx.menu)).toBe('Delete');
        await userEvent.keyboard('{ArrowDown}');
        expect(focused(fx.menu)).toBe('Duplicate');
        await userEvent.keyboard('{ArrowUp}');
        expect(focused(fx.menu)).toBe('Delete');
        await userEvent.keyboard('{Home}');
        expect(focused(fx.menu)).toBe('Duplicate');
    });

    it('jumps to the next item starting with a typed letter', async () => {
        const fx = await setup();

        await userEvent.keyboard('c');
        expect(focused(fx.menu)).toBe('Copy');
        await userEvent.keyboard('c');
        expect(focused(fx.menu)).toBe('Cut');
        await userEvent.keyboard('c');
        expect(focused(fx.menu)).toBe('Copy');
    });

    it.each(['{Enter}', ' '])(
        'selects with %j, closes and returns focus to the trigger',
        async (key) => {
            const fx = await setup();

            await userEvent.keyboard('{ArrowDown}');
            await userEvent.keyboard(key);

            expect(fx.events).toEqual(['select:copy', 'close']);
            expect(fx.menu.open).toBe(false);
            expect(document.activeElement).toBe(fx.trigger);
        },
    );

    it('selects on click', async () => {
        const fx = await setup();

        await userEvent.click(items(fx.menu)[3]);

        expect(fx.events).toEqual(['select:delete', 'close']);
        expect(document.activeElement).toBe(fx.trigger);
    });

    it.each(['{Escape}', '{Tab}'])(
        'closes on %s and returns focus to the trigger',
        async (key) => {
            const fx = await setup();

            await userEvent.keyboard(key);

            expect(fx.menu.open).toBe(false);
            expect(fx.events).toEqual(['close']);
            expect(document.activeElement).toBe(fx.trigger);
        },
    );

    it('returns focus to the trigger when its owner closes it', async () => {
        const fx = await setup();

        fx.menu.open = false;
        await fx.menu.updateComplete;

        expect(document.activeElement).toBe(fx.trigger);
    });

    it('lets an outside press take focus elsewhere', async () => {
        const fx = await setup();
        const input = document.querySelector('input')!;

        await userEvent.click(input);

        expect(fx.menu.open).toBe(false);
        expect(document.activeElement).toBe(input);
    });

    it('can be opened again', async () => {
        const fx = await setup();
        await userEvent.keyboard('{End}{Escape}');
        await open(fx);

        expect(focused(fx.menu)).toBe('Duplicate');
    });
});
