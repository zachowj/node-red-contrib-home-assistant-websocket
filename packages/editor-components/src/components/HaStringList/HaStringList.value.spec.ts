// @vitest-environment jsdom
import './HaStringList.js';

import { beforeEach, describe, expect, it } from 'vitest';

import type { HaStringList } from './HaStringList.js';

const REQUIRED =
    'node-red-contrib-home-assistant-websocket/all:editor-components.common.required';

async function mount(props: Partial<HaStringList>) {
    const list = document.createElement('ha-ws-string-list') as HaStringList;
    const changes: string[][] = [];
    list.addEventListener('change', (e) =>
        changes.push((e as CustomEvent<{ value: string[] }>).detail.value),
    );
    Object.assign(list, props);
    document.body.append(list);
    await list.updateComplete;
    return { list, changes };
}

const inputs = (list: HaStringList) => [
    ...list.shadowRoot!.querySelectorAll('input'),
];

async function click(list: HaStringList, selector: string) {
    list.shadowRoot!.querySelector<HTMLButtonElement>(selector)!.click();
    await list.updateComplete;
}

async function type(list: HaStringList, index: number, text: string) {
    const input = inputs(list)[index];
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await list.updateComplete;
}

beforeEach(() => {
    Object.assign(globalThis, { RED: { _: (id: string) => id } });
    document.body.innerHTML = '';
});

describe('ha-ws-string-list', () => {
    it('shows a row per string as it is, and says nothing', async () => {
        const value = [' a ', '', ' a '];
        const { list, changes } = await mount({ value });

        expect(inputs(list).map((input) => input.value)).toEqual(value);
        expect(list.value).toBe(value);
        expect(changes).toEqual([]);
    });

    it('takes a value set before it is defined', async () => {
        document.body.innerHTML = '<ha-ws-string-list></ha-ws-string-list>';
        const list = document.querySelector('ha-ws-string-list')!;
        list.value = ['a'];
        await list.updateComplete;

        expect(inputs(list).map((input) => input.value)).toEqual(['a']);
    });

    it('adds, edits and removes rows without trimming', async () => {
        const { list, changes } = await mount({ value: ['a'] });

        await click(list, '.add');
        await type(list, 1, '  b  ');
        await click(list, '.remove');

        expect(changes).toEqual([['a', ''], ['a', '  b  '], ['  b  ']]);
        expect(list.value).toEqual(['  b  ']);
    });

    it('names each input after the item label, or the list label', async () => {
        const { list } = await mount({ value: ['a'], label: 'Booleans' });
        expect(inputs(list)[0].getAttribute('aria-label')).toBe('Booleans');

        list.setAttribute('item-label', 'Boolean');
        await list.updateComplete;
        expect(inputs(list)[0].getAttribute('aria-label')).toBe('Boolean');
    });

    it('shows no error unless it is required', async () => {
        const { list } = await mount({ value: [''] });

        expect(list.error).toBe('');
    });

    it.each([
        ['no rows', [], REQUIRED],
        ['only a blank row', [''], REQUIRED],
        ['only whitespace', [' ', '\t'], REQUIRED],
        ['only a null', [null as unknown as string], REQUIRED],
        ['a value', ['a'], ''],
        ['a value among blanks', ['', 'a'], ''],
    ])('when required, checks a list with %s', async (_name, value, error) => {
        const { list } = await mount({ value, required: true });

        expect(list.error).toBe(error);
    });

    it('when required, checks again as rows change', async () => {
        const { list } = await mount({ value: ['a'], required: true });

        await click(list, '.remove');
        expect(list.error).toBe(REQUIRED);
        await click(list, '.add');
        expect(list.error).toBe(REQUIRED);
        await type(list, 0, 'b');
        expect(list.error).toBe('');
        await type(list, 0, ' ');
        expect(list.error).toBe(REQUIRED);
    });
});
