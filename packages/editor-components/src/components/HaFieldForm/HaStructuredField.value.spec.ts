// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { HaStructuredField } from './HaStructuredField.js';

beforeAll(async () => {
    installRedTranslate();
    await import('./HaStructuredField.js');
});
afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(value?: unknown) {
    const el = document.createElement(
        'ha-ws-structured-field',
    ) as HaStructuredField;
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    if (value !== undefined) el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const area = () =>
        el
            .shadowRoot!.querySelector('ha-ws-typed-input')!
            .shadowRoot!.querySelector('input')!;
    const type = async (text: string) => {
        area().value = text;
        area().dispatchEvent(new Event('input'));
        await el.updateComplete;
    };
    return { el, events, area, type };
}

describe('ha-ws-structured-field value contract', () => {
    it('is an empty object until set', async () => {
        const { el, events } = await mount();
        expect(el.value).toEqual({});
        expect(events).toEqual([]);
    });

    it('shows a stored object as JSON and fires nothing', async () => {
        const { area, events } = await mount({ a: [1, 2], b: 'x' });
        expect(area().value).toBe('{"a":[1,2],"b":"x"}');
        expect(events).toEqual([]);
    });

    it('fires nothing when the node editor sets the value', async () => {
        const { el, events, area } = await mount({ a: 1 });
        el.value = { b: 2 };
        await el.updateComplete;
        expect(events).toEqual([]);
        expect(area().value).toBe('{"b":2}');
    });

    it('fires the parsed value on user input', async () => {
        const { events, type } = await mount({});
        await type('{"a": 1}');
        await type('[1, 2]');
        expect(events).toEqual([{ a: 1 }, [1, 2]]);
    });

    it('does not rewrite what the user typed', async () => {
        const { area, type } = await mount({});
        await type('{"a":1}');
        expect(area().value).toBe('{"a":1}');
    });

    it('keeps text that does not parse as a string, and marks it', async () => {
        const { el, events, area, type } = await mount({});
        await type('{"a": ');
        expect(events).toEqual(['{"a": ']);
        expect(el.value).toBe('{"a": ');
        expect(area().getAttribute('aria-invalid')).toBe('true');
        await type('{"a": 1}');
        expect(events.at(-1)).toEqual({ a: 1 });
        expect(area().hasAttribute('aria-invalid')).toBe(false);
    });

    it('shows a stored string that is not a structure as it is, marked', async () => {
        const { area, events } = await mount('{"a": ');
        expect(area().value).toBe('{"a": ');
        expect(area().getAttribute('aria-invalid')).toBe('true');
        expect(events).toEqual([]);
    });

    it('shows a stored scalar or null without marking it', async () => {
        for (const stored of [5, true, null]) {
            const { area, events } = await mount(stored);
            expect(area().hasAttribute('aria-invalid')).toBe(false);
            expect(events).toEqual([]);
            document.body.innerHTML = '';
        }
    });

    it('fires undefined, not {}, when the box is cleared', async () => {
        const { events, type } = await mount({ a: 1 });
        await type('');
        expect(events).toEqual([undefined]);
    });
});
