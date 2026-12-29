// @vitest-environment jsdom
import './HaAttributeList.js';

import { beforeEach, describe, expect, it } from 'vitest';

import type { NRTypedInput } from '../NRTypedInput/NRTypedInput.js';
import type { EntityAttribute, HaAttributeList } from './HaAttributeList.js';

async function mount(value: EntityAttribute[]) {
    const list = document.createElement(
        'ha-ws-attribute-list',
    ) as HaAttributeList;
    list.label = 'Attribute';
    const changes: EntityAttribute[][] = [];
    list.addEventListener('change', (e) =>
        changes.push(
            (e as CustomEvent<{ value: EntityAttribute[] }>).detail.value,
        ),
    );
    list.value = value;
    document.body.append(list);
    await list.updateComplete;
    return { list, changes };
}

const key = (list: HaAttributeList) => list.shadowRoot!.querySelector('input')!;
const typed = (list: HaAttributeList) =>
    list.shadowRoot!.querySelector<NRTypedInput>('ha-ws-typed-input')!;

beforeEach(() => {
    Object.assign(globalThis, { RED: { _: (id: string) => id } });
    document.body.innerHTML = '';
});

describe('ha-ws-attribute-list', () => {
    it('shows each attribute as stored, and says nothing', async () => {
        const value = [{ property: ' a ', value: ' 1 ', valueType: 'mystery' }];
        const { list, changes } = await mount(value);

        expect(key(list).value).toBe(' a ');
        expect(key(list).getAttribute('aria-label')).toBe('Attribute');
        expect(typed(list).value).toBe(' 1 ');
        expect(typed(list).type).toBe('mystery');
        expect(list.value).toBe(value);
        expect(changes).toEqual([]);
    });

    it('offers the attribute value types', async () => {
        const { list } = await mount([
            { property: '', value: '', valueType: 'str' },
        ]);

        expect(typed(list).types).toEqual([
            'str',
            'num',
            'bool',
            'date',
            'jsonata',
            'msg',
            'flow',
            'global',
        ]);
    });

    it('adds an empty string attribute', async () => {
        const { list, changes } = await mount([]);

        list.shadowRoot!.querySelector<HTMLButtonElement>('.add')!.click();

        expect(changes).toEqual([
            [{ property: '', value: '', valueType: 'str' }],
        ]);
    });

    it('takes a typed key and value', async () => {
        const { list } = await mount([
            { property: '', value: '', valueType: 'str' },
        ]);

        key(list).value = 'temperature';
        key(list).dispatchEvent(new Event('input', { bubbles: true }));
        await list.updateComplete;
        typed(list).dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { type: 'num', value: '21' },
            }),
        );

        expect(list.value).toEqual([
            { property: 'temperature', value: '21', valueType: 'num' },
        ]);
    });
});
