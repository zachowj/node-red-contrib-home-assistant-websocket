// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { NRSelect } from '../NRSelect/NRSelect.js';
import type { NRSelectField } from './NRSelectField.js';

beforeAll(async () => {
    installRedTranslate();
});

afterEach(() => {
    document.body.innerHTML = '';
});

/** As the tray HTML has it: options as children, before any translation. */
function create() {
    const el = document.createElement('ha-ws-select-field') as NRSelectField;
    el.innerHTML = `
        <option value="start">Start</option>
        <option value="end">  End
        </option>`;
    const events: string[] = [];
    for (const type of ['value-changed', 'change']) {
        el.addEventListener(type, () => events.push(type));
    }
    document.body.append(el);
    return { el, events };
}

async function mount() {
    await import('./NRSelectField.js');
    const { el, events } = create();
    await el.updateComplete;
    const select = el.shadowRoot!.querySelector<NRSelect>('ha-ws-select')!;
    /** The user picking from the list. */
    const pick = (value: string) => {
        select.value = value;
        select.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
    };
    return { el, select, events, pick };
}

describe('ha-ws-select-field value contract', () => {
    it('keeps a value set before it is defined', async () => {
        const { el, events } = create();
        jQuery(el).val('end');
        expect(customElements.get('ha-ws-select-field')).toBeUndefined();

        await import('./NRSelectField.js');

        expect(jQuery(el).val()).toBe('end');
        await el.updateComplete;
        expect(el.shadowRoot!.querySelector('ha-ws-select')!.value).toBe('end');
        expect(events).toEqual([]);
    });

    it('takes its options from its `<option>` children', async () => {
        const { select } = await mount();

        expect(select.items).toEqual([
            { value: 'start', label: 'Start' },
            { value: 'end', label: 'End' },
        ]);
    });

    // Node-RED translates the options after the element is defined
    it('follows options that change', async () => {
        const { el, select } = await mount();

        el.querySelector('option')!.textContent = 'Beginn';
        el.insertAdjacentHTML('beforeend', '<option value="x">X</option>');

        await expect
            .poll(() => select.items.map((item) => item.label))
            .toEqual(['Beginn', 'End', 'X']);
    });

    it('keeps a value that is not among its options', async () => {
        const { el, select, events } = await mount();

        jQuery(el).val('middle');
        await el.updateComplete;

        expect(jQuery(el).val()).toBe('middle');
        expect(select.value).toBe('middle');
        expect(events).toEqual([]);
    });

    it('takes a pick, and fires each event once', async () => {
        const { el, events, pick } = await mount();
        const bubbled: unknown[] = [];
        const listen = (e: Event) => bubbled.push((e as CustomEvent).detail);
        document.body.addEventListener('value-changed', listen);

        pick('end');
        document.body.removeEventListener('value-changed', listen);

        expect(el.value).toBe('end');
        expect(events).toEqual(['value-changed', 'change']);
        expect(bubbled).toEqual([{ value: 'end' }]);
    });
});

describe('ha-ws-select-field without a value', () => {
    it('picks nothing', async () => {
        const { el, select } = await mount();
        el.value = null as unknown as string;
        await el.updateComplete;

        expect(select.value).toBe('');
    });
});
