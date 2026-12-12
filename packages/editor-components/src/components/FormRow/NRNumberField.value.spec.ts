// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { NRNumberField } from './NRNumberField.js';

beforeAll(async () => {
    installRedTranslate();
});

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(value: unknown, attributes = {}) {
    await import('./NRNumberField.js');
    const el = document.createElement('ha-ws-number-field') as NRNumberField;
    Object.assign(el, attributes);
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    el.value = value as string;
    document.body.append(el);
    await el.updateComplete;
    const input = el.shadowRoot!.querySelector('input')!;
    const type = (text: string) => {
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    return { el, input, events, type };
}

describe('ha-ws-number-field value contract', () => {
    it('keeps a value set before it is defined', async () => {
        const el = document.createElement(
            'ha-ws-number-field',
        ) as NRNumberField;
        const events: Event[] = [];
        el.addEventListener('value-changed', (e) => events.push(e));
        document.body.append(el);
        jQuery(el).val('5');
        expect(customElements.get('ha-ws-number-field')).toBeUndefined();

        await import('./NRNumberField.js');
        await el.updateComplete;

        expect(jQuery(el).val()).toBe('5');
        expect(el.shadowRoot!.querySelector('input')!.value).toBe('5');
        expect(events).toEqual([]);
    });

    it.each([
        ['a number', 3],
        ['a numeric string', '3'],
        ['an exponent', '1e3'],
        ['nothing', ''],
        ['one below min', '0'],
    ])('reads back %s unchanged in a number input', async (_, value) => {
        const { el, input, events } = await mount(value, { min: 1 });
        expect(el.value).toBe(value);
        expect(input.type).toBe('number');
        expect(input.value).toBe(String(value));
        expect(events).toEqual([]);
    });

    it.each(['abc', '{{ count }}', ' 5', '5.', '1e999'])(
        'keeps and shows %j, which a number input would blank',
        async (value) => {
            const { el, input, events } = await mount(value);
            expect(el.value).toBe(value);
            expect(input.type).toBe('text');
            expect(input.value).toBe(value);
            expect(events).toEqual([]);
        },
    );

    it('passes min, max and step to the native input', async () => {
        const { input } = await mount('5', { min: 1, max: 10, step: 0.5 });
        expect(input.min).toBe('1');
        expect(input.max).toBe('10');
        expect(input.step).toBe('0.5');
    });

    it('takes what the user types as a string', async () => {
        const { el, events, type } = await mount(1);
        type('12');
        expect(el.value).toBe('12');
        expect(events).toEqual(['12']);
    });

    it('fires change on the host, which Node-RED validates on', async () => {
        const { el, input, type } = await mount('1');
        const seen: unknown[] = [];
        el.addEventListener('change', () => seen.push(el.value));
        type('2');

        input.dispatchEvent(new Event('change', { bubbles: true }));

        expect(seen).toEqual(['2']);
    });

    it('stays a text input while a stored value is being fixed', async () => {
        const { el, input, type } = await mount('abc');
        type('4');
        await el.updateComplete;
        expect(input.type).toBe('text');

        input.dispatchEvent(new Event('change'));
        await el.updateComplete;
        expect(input.type).toBe('number');
        expect(input.value).toBe('4');
    });
});
