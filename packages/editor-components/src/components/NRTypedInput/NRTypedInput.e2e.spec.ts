import './NRTypedInput.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { NRTypedInput } from './NRTypedInput.js';

async function mount(type: string, value: string) {
    const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
    el.types = ['str', 'num', 'bool'];
    el.type = type;
    el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail),
    );
    return { el, events };
}

async function pick(el: NRTypedInput, selector: string, value: string) {
    const select = el.shadowRoot!.querySelector(selector)!;
    await userEvent.click(select.shadowRoot!.querySelector('button')!);
    const option = () =>
        select.shadowRoot!.querySelector(`[data-value="${value}"]`);
    await expect.poll(option).not.toBeNull();
    await userEvent.click(option()!);
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-typed-input events from its selects', () => {
    it('fires one {type, value} event for a picked type', async () => {
        const { el, events } = await mount('str', 'x');
        await pick(el, 'ha-ws-select.type-select', 'num');
        await el.updateComplete;
        expect(events).toEqual([{ type: 'num', value: 'x' }]);
    });

    it('fires one {type, value} event for a picked option', async () => {
        const { el, events } = await mount('bool', 'true');
        await pick(el, 'ha-ws-select.option-select', 'false');
        await el.updateComplete;
        expect(events).toEqual([{ type: 'bool', value: 'false' }]);
    });
});
