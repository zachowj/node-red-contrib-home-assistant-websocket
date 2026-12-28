// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { NRCheckbox } from './NRCheckbox.js';

beforeAll(async () => {
    installRedTranslate();
});

afterEach(() => {
    document.body.innerHTML = '';
});

/** As the markup for Node-RED has it. */
function create() {
    const el = document.createElement('ha-ws-checkbox') as NRCheckbox;
    el.setAttribute('type', 'checkbox');
    const events: string[] = [];
    for (const type of ['value-changed', 'change']) {
        el.addEventListener(type, () => events.push(type));
    }
    document.body.append(el);
    return { el, events };
}

async function mount() {
    await import('./NRCheckbox.js');
    const { el, events } = create();
    await el.updateComplete;
    const input = el.shadowRoot!.querySelector('input')!;
    return { el, input, events };
}

describe('ha-ws-checkbox value contract', () => {
    it('keeps a state set before it is defined', async () => {
        const { el, events } = create();
        jQuery(el).prop('checked', true);
        expect(customElements.get('ha-ws-checkbox')).toBeUndefined();

        await import('./NRCheckbox.js');

        expect(jQuery(el).prop('checked')).toBe(true);
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector('input')!.checked).toBe(true);
        expect(events).toEqual([]);
    });

    it('fires nothing when the editor sets it', async () => {
        const { el, input, events } = await mount();

        el.checked = true;
        await el.updateComplete;

        expect(input.checked).toBe(true);
        expect(events).toEqual([]);
    });

    // Node-RED hands over the stored value, and saves what the property reads
    it.each([
        ['true', true],
        ['', false],
        [1, true],
        [null, false],
    ])(
        'reads %j back as a native checkbox would: %j',
        async (stored, checked) => {
            const { el, events } = await mount();

            jQuery(el).prop('checked', stored);

            expect(el.checked).toBe(checked);
            expect(events).toEqual([]);
        },
    );

    it('takes a click, and fires `change` for Node-RED', async () => {
        const { el, input, events } = await mount();

        input.click();

        expect(el.checked).toBe(true);
        expect(events).toEqual(['value-changed', 'change']);
    });
});
