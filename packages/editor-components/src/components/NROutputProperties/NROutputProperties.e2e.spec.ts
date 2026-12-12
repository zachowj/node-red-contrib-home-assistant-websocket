import './NROutputProperties.js';

import { afterEach, describe, expect, it } from 'vitest';

import type {
    NROutputProperties,
    OutputPropertyValue,
} from './NROutputProperties.js';

const SAMPLE: OutputPropertyValue[] = [
    {
        keyType: 'msg',
        keyValue: 'temperature',
        valueType: 'msg',
        valueValue: 'payload.temp',
    },
    {
        keyType: 'msg',
        keyValue: 'humidity',
        valueType: 'msg',
        valueValue: 'payload.humidity',
    },
    {
        keyType: 'msg',
        keyValue: 'timestamp',
        valueType: 'num',
        valueValue: '1234567890',
    },
];

async function mount(): Promise<NROutputProperties> {
    const el = document.createElement(
        'ha-ws-output-properties',
    ) as NROutputProperties;
    document.body.append(el);
    await el.updateComplete;
    return el;
}

function $(el: NROutputProperties, selector: string): HTMLElement | null {
    return el.shadowRoot!.querySelector<HTMLElement>(selector);
}

function $$(el: NROutputProperties, selector: string): HTMLElement[] {
    return [...el.shadowRoot!.querySelectorAll<HTMLElement>(selector)];
}

async function click(
    el: NROutputProperties,
    button: HTMLElement,
): Promise<void> {
    button.click();
    await el.updateComplete;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-output-properties', () => {
    it('renders the title, add button, and empty state', async () => {
        const el = await mount();

        expect($(el, '.title')!.textContent!.trim()).toBe('Output properties');
        expect($(el, 'button.add')).not.toBeNull();
        expect($(el, '.empty-state')!.textContent).toContain(
            'No output properties defined',
        );
    });

    it('adds a row with key and value inputs and a remove button', async () => {
        const el = await mount();
        await click(el, $(el, 'button.add')!);

        expect($$(el, '.property-row')).toHaveLength(1);
        expect($(el, '.equals')!.textContent).toBe('=');
        expect($$(el, 'ha-ws-typed-input')).toHaveLength(2);
        expect($(el, 'button.remove')).not.toBeNull();
        expect($(el, '.empty-state')).toBeNull();
    });

    it('adds multiple rows', async () => {
        const el = await mount();
        for (let i = 0; i < 3; i++) await click(el, $(el, 'button.add')!);

        expect($$(el, '.property-row')).toHaveLength(3);
        expect($$(el, 'ha-ws-typed-input')).toHaveLength(6);
    });

    it('removes a row, and shows the empty state when none are left', async () => {
        const el = await mount();
        await click(el, $(el, 'button.add')!);
        await click(el, $(el, 'button.add')!);

        await click(el, $$(el, 'button.remove')[0]);
        expect($$(el, '.property-row')).toHaveLength(1);

        await click(el, $(el, 'button.remove')!);
        expect($$(el, '.property-row')).toHaveLength(0);
        expect($(el, '.empty-state')).not.toBeNull();
    });

    it('setValues renders one row per value and getValues returns them', async () => {
        const el = await mount();

        el.setValues(SAMPLE);
        await el.updateComplete;

        expect($$(el, '.property-row')).toHaveLength(3);
        expect(el.getValues()).toEqual(SAMPLE);
    });

    it('setValues([]) clears all rows', async () => {
        const el = await mount();
        el.setValues(SAMPLE);
        await el.updateComplete;

        el.setValues([]);
        await el.updateComplete;

        expect(el.getValues()).toEqual([]);
        expect($(el, '.empty-state')).not.toBeNull();
    });
});
