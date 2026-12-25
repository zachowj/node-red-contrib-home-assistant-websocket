// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { HaTextList } from './HaTextList.js';

beforeAll(async () => {
    installRedTranslate();
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    await import('./HaTextList.js');
});
afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(value?: unknown[]) {
    const el = document.createElement('ha-ws-text-list') as HaTextList;
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    if (value) el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const list = el.shadowRoot!.querySelector(
        'ha-ws-editable-list',
    ) as HTMLElement & { updateComplete: Promise<boolean> };
    await list.updateComplete;
    return { el, events, list };
}

describe('ha-ws-text-list value contract', () => {
    it('is an empty array until set', async () => {
        const { el, events } = await mount();
        expect(el.value).toEqual([]);
        expect(events).toEqual([]);
    });

    it('fires nothing when the node editor sets the value', async () => {
        const { el, events } = await mount(['a']);
        el.value = ['b', 'c'];
        await el.updateComplete;
        expect(events).toEqual([]);
        expect(el.value).toEqual(['b', 'c']);
    });

    it('keeps an entry that is not a string until the user edits it', async () => {
        const { el, events } = await mount([5 as unknown as string]);
        expect(events).toEqual([]);
        expect(el.value).toEqual([5]);
    });

    it('shows an empty entry as an empty box', async () => {
        const { list } = await mount([null]);
        const field = list.shadowRoot!.querySelector(
            'ha-ws-text-field',
        ) as HTMLElement & { value: string };
        expect(field.value).toBe('');
    });

    it('takes the value of a suggesting box', async () => {
        const { el, events, list } = await mount(['a']);
        el.suggest = true;
        await el.updateComplete;
        await list.updateComplete;
        list.shadowRoot!.querySelector(
            'ha-ws-property-combobox',
        )!.dispatchEvent(
            new CustomEvent('value-changed', { detail: { value: 'b' } }),
        );
        expect(events).toEqual([['b']]);
    });

    it('fires the array on user input', async () => {
        const { el, events, list } = await mount(['a']);
        list.shadowRoot!.querySelector<HTMLButtonElement>('.add')!.click();
        await el.updateComplete;
        expect(events).toEqual([['a', '']]);
        expect(el.value).toEqual(['a', '']);
    });
});
