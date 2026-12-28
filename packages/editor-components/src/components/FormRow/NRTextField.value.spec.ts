// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { NRTextField } from './NRTextField.js';

beforeAll(async () => {
    installRedTranslate();
});

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(value: string) {
    await import('./NRTextField.js');
    const el = document.createElement('ha-ws-text-field') as NRTextField;
    const events: string[] = [];
    for (const type of ['value-changed', 'change']) {
        el.addEventListener(type, () => events.push(type));
    }
    el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const input = el.shadowRoot!.querySelector('input')!;
    const type = (text: string) => {
        input.value = text;
        input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const commit = () =>
        input.dispatchEvent(new Event('change', { bubbles: true }));
    return { el, input, events, type, commit };
}

describe('ha-ws-text-field value contract', () => {
    it('keeps a value set before it is defined', async () => {
        const el = document.createElement('ha-ws-text-field') as NRTextField;
        const events: Event[] = [];
        el.addEventListener('value-changed', (e) => events.push(e));
        el.addEventListener('change', (e) => events.push(e));
        document.body.append(el);
        jQuery(el).val('kitchen');
        expect(customElements.get('ha-ws-text-field')).toBeUndefined();

        await import('./NRTextField.js');

        expect(jQuery(el).val()).toBe('kitchen');
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector('input')!.value).toBe('kitchen');
        expect(events).toEqual([]);
    });

    it('fires nothing when the editor sets it', async () => {
        const { el, input, events } = await mount('a');

        el.value = 'b';
        await el.updateComplete;

        expect(input.value).toBe('b');
        expect(events).toEqual([]);
    });

    it('takes what the user types, and fires `change` for Node-RED', async () => {
        const { el, events, type, commit } = await mount('a');

        type('ab');
        expect(el.value).toBe('ab');
        commit();

        expect(events).toEqual(['value-changed', 'change']);
    });

    it('shows its placeholder', async () => {
        const { el, input } = await mount('');

        el.placeholder = 'All events';
        await el.updateComplete;

        expect(input.placeholder).toBe('All events');
    });
});

describe('ha-ws-text-field without a value', () => {
    it('shows an empty box', async () => {
        await import('./NRTextField.js');
        const el = document.createElement('ha-ws-text-field');
        document.body.append(el);
        el.value = null as unknown as string;
        await el.updateComplete;

        expect(el.shadowRoot!.querySelector('input')!.value).toBe('');
    });
});
