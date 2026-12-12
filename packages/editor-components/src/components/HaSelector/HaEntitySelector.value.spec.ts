// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';

import type { HaEntitySelector } from './HaEntitySelector.js';

const TAG = 'ha-ws-entity-selector';
const items = [
    { value: 'light.kitchen', label: 'Kitchen Light' },
    { value: 'lock.front_door', label: 'Front Door' },
];

/** An element as the edit template leaves it: in the page, not yet defined. */
function insert(html = `<${TAG} id="node-input-entity"></${TAG}>`) {
    document.body.innerHTML = html;
    const el = document.body.firstElementChild as HaEntitySelector;
    const changes: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        changes.push((e as CustomEvent<{ value: unknown }>).detail.value),
    );
    return { el, changes };
}

async function mount(props: Partial<HaEntitySelector> = {}) {
    await import('./HaEntitySelector.js');
    const { el, changes } = insert();
    Object.assign(el, { items }, props);
    await el.updateComplete;
    return { el, changes };
}

const field = (el: HaEntitySelector) =>
    el.shadowRoot!.querySelector<HTMLElement>('#control')!;
const chips = (el: HaEntitySelector) =>
    [...el.shadowRoot!.querySelectorAll('.chip-label')].map(
        (chip) => chip.textContent,
    );

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-entity-selector value contract', () => {
    // first, while the element is still undefined
    it('keeps a value set before the element is defined', async () => {
        const { el, changes } = insert();
        // what jQuery's .val(x) does
        el.value = 'sensor.gone';
        await import('./HaEntitySelector.js');
        // readable at once, not only after the first render
        expect(el.value).toBe('sensor.gone');
        await el.updateComplete;
        expect(el.value).toBe('sensor.gone');
        expect(field(el).textContent).toContain('sensor.gone');
        expect(changes).toEqual([]);
    });

    it('keeps and shows a value that is not among the items', async () => {
        const { el, changes } = await mount({ value: 'sensor.gone' });
        expect(el.value).toBe('sensor.gone');
        expect(field(el).textContent).toContain('sensor.gone');
        expect(changes).toEqual([]);
    });

    it('keeps an empty value', async () => {
        const { el, changes } = await mount({ value: '' });
        expect(el.value).toBe('');
        expect(changes).toEqual([]);
    });

    it('keeps a value the domain filter would not offer', async () => {
        const { el, changes } = await mount({
            value: 'lock.front_door',
            domain: 'light',
        });
        expect(el.value).toBe('lock.front_door');
        expect(field(el).textContent).toContain('Front Door');
        expect(changes).toEqual([]);
    });

    it('keeps the value when the items change', async () => {
        const { el, changes } = await mount({ value: 'light.kitchen' });
        el.items = [];
        await el.updateComplete;
        expect(el.value).toBe('light.kitchen');
        expect(changes).toEqual([]);
    });

    it('keeps an array of ids, unknown ones included', async () => {
        const value = ['sensor.gone', 'light.kitchen'];
        const { el, changes } = await mount({ multiple: true, value });
        expect(el.value).toBe(value);
        expect(chips(el)).toEqual(['sensor.gone', 'Kitchen Light']);
        expect(changes).toEqual([]);
    });

    it('does not turn an empty string into a list when multiple', async () => {
        const { el, changes } = await mount({ multiple: true, value: '' });
        expect(el.value).toBe('');
        expect(chips(el)).toEqual([]);
        expect(changes).toEqual([]);
    });
});
