import './NRCombobox.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { NRCombobox } from './NRCombobox.js';

const WORDS = [
    'alpha',
    'beta',
    ...Array.from({ length: 20 }, (_, i) => `item${i}`),
];

async function mount(value = '') {
    const el = document.createElement('ha-ws-combobox') as NRCombobox;
    el.label = 'Property';
    el.value = value;
    el.search = (q) =>
        WORDS.filter((w) => w.includes(q)).map((w) => ({
            value: w,
            label: w,
        }));
    const after = document.createElement('button');
    document.body.append(el, after);
    await el.updateComplete;
    const events: string[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    const input = el.shadowRoot!.querySelector('input')!;
    const attr = (name: string) => () => input.getAttribute(name);
    const activeText = () => {
        const id = input.getAttribute('aria-activedescendant');
        return id
            ? el.shadowRoot!.querySelector(`#${id}`)?.textContent?.trim()
            : null;
    };
    const status = () =>
        el.shadowRoot!.querySelector('[role="status"]')!.textContent!.trim();
    return { el, events, input, attr, activeText, status, after };
}

/** Focus the input and type over its text. */
async function type(input: HTMLInputElement, text: string) {
    input.focus();
    input.select();
    await userEvent.keyboard(text);
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-combobox', () => {
    it('offers what a new search finds while the list is open', async () => {
        const { el, input, attr, activeText, status } = await mount();
        input.focus();
        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(attr('aria-expanded')).toBe('true');
        await userEvent.keyboard('{ArrowDown}{ArrowDown}');
        await expect.poll(activeText).toBe('beta');

        el.search = () =>
            ['aardvark', 'beta'].map((w) => ({ value: w, label: w }));

        await expect.poll(status).toBe('Results: 2');
        await expect.poll(activeText).toBe('beta');
    });

    it('has no results when the search returns nothing', async () => {
        const { el, input, events, status } = await mount();
        el.search = () => undefined as never;
        await type(input, 'custom');
        await expect.poll(status).toBe('Results: 0');
        await userEvent.keyboard('{Tab}');
        expect(events).toEqual(['custom']);
    });

    it('says that a search failed, until one succeeds', async () => {
        const { el, input, events, attr, status } = await mount();
        const search = el.search!;
        el.search = () => Promise.reject(new Error('offline'));
        const popover = el.shadowRoot!.querySelector('ha-ws-anchored-popover')!;
        const message = () => popover.querySelector<HTMLElement>('.failed');
        input.focus();
        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(status).toBe('Search failed');
        await expect.poll(() => popover.matches(':popover-open')).toBe(true);
        expect(message()!.checkVisibility()).toBe(true);
        expect(message()!.textContent!.trim()).toBe('Search failed');
        expect(attr('aria-expanded')()).toBe('false');

        await userEvent.keyboard('{Escape}');
        await expect.poll(() => popover.matches(':popover-open')).toBe(false);
        expect(status()).toBe('');

        el.search = search;
        await userEvent.keyboard('beta');
        await expect.poll(status).toBe('Results: 1');
        expect(message()).toBeNull();
        await userEvent.keyboard('{Tab}');
        expect(events).toEqual(['beta']);
    });

    it('shows a chevron only when asked, and it opens and closes the list', async () => {
        const { el, input } = await mount();
        const chevron = () =>
            el.shadowRoot!.querySelector<HTMLButtonElement>('.chevron');
        expect(chevron()).toBeNull();

        el.chevron = true;
        await el.updateComplete;
        await userEvent.click(chevron()!);
        await expect
            .poll(() => input.getAttribute('aria-expanded'))
            .toBe('true');
        expect(el.shadowRoot!.activeElement).toBe(input);

        await userEvent.click(chevron()!);
        await expect
            .poll(() => input.getAttribute('aria-expanded'))
            .toBe('false');
    });

    it('describes the input with the description it is given', async () => {
        const { el, input } = await mount();
        expect(input.hasAttribute('aria-describedby')).toBe(false);

        el.description = 'A path such as state.';
        await el.updateComplete;

        const id = input.getAttribute('aria-describedby')!;
        expect(el.shadowRoot!.getElementById(id)!.textContent!.trim()).toBe(
            'A path such as state.',
        );
    });

    it('has the combobox roles and announces the result count', async () => {
        const { input, attr, status } = await mount();
        expect(input.getAttribute('role')).toBe('combobox');
        expect(input.getAttribute('aria-autocomplete')).toBe('list');
        expect(input.getAttribute('aria-label')).toBe('Property');
        expect(attr('aria-expanded')()).toBe('false');
        await type(input, 'item1');
        await expect.poll(attr('aria-expanded')).toBe('true');
        expect(attr('aria-controls')()).toBeTruthy();
        await expect.poll(status).toBe('Results: 11');
    });

    it('announces no count until the search has answered', async () => {
        const { el, input, status } = await mount();
        let answer = (_items: []) => {};
        el.search = () => new Promise((resolve) => (answer = resolve));
        input.focus();
        await userEvent.keyboard('{ArrowDown}');
        await el.updateComplete;
        expect(status()).toBe('');
        await new Promise((resolve) => setTimeout(resolve, 20));
        answer([]);
        await expect.poll(status).toBe('Results: 0');
        await userEvent.keyboard('x');
        await expect.poll(status).toBe('');
    });

    it('moves with arrows and pages, and commits with Enter', async () => {
        const { el, events, input, attr, activeText } = await mount();
        input.focus();
        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(attr('aria-expanded')).toBe('true');
        expect(activeText()).toBeNull();
        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(activeText).toBe('alpha');
        await userEvent.keyboard('{PageDown}');
        await expect.poll(activeText).toBe('item8');
        await userEvent.keyboard('{PageUp}');
        await expect.poll(activeText).toBe('alpha');
        await userEvent.keyboard('{ArrowDown}{Enter}');
        expect(el.value).toBe('beta');
        expect(events).toEqual(['beta']);
        expect(attr('aria-expanded')()).toBe('false');
        expect(el.shadowRoot!.activeElement).toBe(input);
    });

    it('commits custom text with Enter, not on each key', async () => {
        const { el, events, input } = await mount('old');
        await type(input, 'it');
        expect(events).toEqual([]);
        await userEvent.keyboard('{Enter}');
        expect(el.value).toBe('it');
        expect(events).toEqual(['it']);
    });

    it('closes on the first Escape and reverts on the second', async () => {
        const { events, input, attr } = await mount('old');
        const escaped: string[] = [];
        const listen = (e: KeyboardEvent) => {
            if (e.key === 'Escape') escaped.push(e.key);
        };
        document.addEventListener('keydown', listen);
        await type(input, 'al');
        await expect.poll(attr('aria-expanded')).toBe('true');
        await userEvent.keyboard('{Escape}');
        expect(attr('aria-expanded')()).toBe('false');
        expect(input.value).toBe('al');
        await userEvent.keyboard('{Escape}');
        await expect.poll(() => input.value).toBe('old');
        expect(escaped).toEqual([]);
        await userEvent.keyboard('{Escape}');
        expect(escaped).toEqual(['Escape']);
        expect(events).toEqual([]);
        document.removeEventListener('keydown', listen);
    });

    it('commits the typed text on Tab', async () => {
        const { events, input } = await mount();
        await type(input, 'alp');
        await userEvent.keyboard('{Tab}');
        expect(events).toEqual(['alp']);
    });

    it('commits the typed text on blur', async () => {
        const { events, input, after } = await mount();
        await type(input, 'custom');
        await userEvent.click(after);
        expect(events).toEqual(['custom']);
    });

    it('commits a clicked option', async () => {
        const { el, events, input, attr } = await mount();
        await type(input, 'bet');
        await expect.poll(attr('aria-expanded')).toBe('true');
        const option = () =>
            el.shadowRoot!.querySelector<HTMLElement>('[data-value="beta"]');
        await expect.poll(option).not.toBeNull();
        await userEvent.click(option()!);
        expect(events).toEqual(['beta']);
        expect(input.value).toBe('beta');
    });

    it('widens the list past a narrow field to fit its suggestions', async () => {
        const { el, input, attr } = await mount();
        const long = 'a_rather_long_suggestion_name';
        el.search = () => [{ value: long, label: long }];
        el.style.width = '60px';
        await type(input, 'a');
        await expect.poll(attr('aria-expanded')).toBe('true');
        const option = () =>
            el.shadowRoot!.querySelector<HTMLElement>(`[data-value="${long}"]`);
        await expect.poll(option).not.toBeNull();
        await expect
            .poll(() => option()!.scrollWidth - option()!.clientWidth)
            .toBe(0);
        expect(option()!.getBoundingClientRect().width).toBeGreaterThan(150);
    });

    it('commits before Ctrl+Enter reaches the editor', async () => {
        const { el, input } = await mount();
        let seen = '';
        const listen = (e: KeyboardEvent) => {
            if (e.key === 'Enter') seen = el.value;
        };
        document.addEventListener('keydown', listen);
        await type(input, 'abc');
        await userEvent.keyboard('{Control>}{Enter}{/Control}');
        expect(seen).toBe('abc');
        document.removeEventListener('keydown', listen);
    });
});
