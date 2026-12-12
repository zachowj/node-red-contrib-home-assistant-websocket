import './HaConditionsNodeEditor.js';

import { afterEach, describe, expect, it } from 'vitest';

import type {
    HaConditionsNodeEditor,
    OutputValue,
} from './HaConditionsNodeEditor.js';

async function mount(): Promise<HaConditionsNodeEditor> {
    const el = document.createElement(
        'ha-ws-conditions-node-editor',
    ) as HaConditionsNodeEditor;
    document.body.append(el);
    await el.updateComplete;
    return el;
}

function panels(el: HaConditionsNodeEditor): HTMLElement[] {
    return [...el.shadowRoot!.querySelectorAll<HTMLElement>('vaadin-details')];
}

function titles(el: HaConditionsNodeEditor): string[] {
    return panels(el).map((p) =>
        p.querySelector('.panel-title')!.textContent!.trim(),
    );
}

async function clickAdd(el: HaConditionsNodeEditor): Promise<void> {
    el.shadowRoot!.querySelector<HTMLButtonElement>('button.add')!.click();
    await el.updateComplete;
}

async function clickRemove(
    el: HaConditionsNodeEditor,
    index: number,
): Promise<void> {
    const button = [...panels(el)[index].querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Remove',
    )!;
    button.click();
    await el.updateComplete;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-conditions-node-editor', () => {
    it('renders one filled output panel and an add button by default', async () => {
        const el = await mount();

        expect(panels(el)).toHaveLength(1);
        expect(panels(el)[0].getAttribute('theme')).toBe('filled');
        expect(titles(el)).toEqual(['Output 1']);

        const add = el.shadowRoot!.querySelector('button.add')!;
        expect(add.textContent!.trim()).toBe('+ Add Output');
    });

    it('adds outputs and numbers them in order', async () => {
        const el = await mount();

        await clickAdd(el);
        expect(titles(el)).toEqual(['Output 1', 'Output 2']);

        await clickAdd(el);
        expect(titles(el)).toEqual(['Output 1', 'Output 2', 'Output 3']);
    });

    it('removes outputs and renumbers the rest', async () => {
        const el = await mount();
        await clickAdd(el);
        await clickAdd(el);

        await clickRemove(el, 0);
        expect(titles(el)).toEqual(['Output 1', 'Output 2']);

        await clickRemove(el, 0);
        expect(titles(el)).toEqual(['Output 1']);
    });

    it('getValues returns the default output without internal ids', async () => {
        const el = await mount();

        const values = el.getValues();
        expect(values).toHaveLength(1);
        expect(values[0]).toMatchObject({
            title: 'Output 1',
            outputMode: 'default',
        });
        expect(values[0].conditions).not.toHaveProperty('id');
    });

    it('setValues replaces the outputs and renumbers their titles', async () => {
        const el = await mount();
        const values: OutputValue[] = [
            {
                title: 'A',
                outputMode: 'default',
                conditions: { condition: 'and', conditions: [] },
            },
            {
                title: 'B',
                outputMode: 'default',
                conditions: { condition: 'or', conditions: [] },
            },
        ];

        el.setValues(values);
        await el.updateComplete;

        expect(panels(el)).toHaveLength(2);
        const after = el.getValues();
        expect(after.map((v) => v.title)).toEqual(['Output 1', 'Output 2']);
        expect(after.map((v) => v.conditions)).toEqual([
            { condition: 'and', conditions: [] },
            { condition: 'or', conditions: [] },
        ]);
    });
});
