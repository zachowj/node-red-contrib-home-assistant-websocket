// @vitest-environment jsdom
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';

import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import { html } from '@ha-websocket/editor-components/template';
import { beforeEach, describe, expect, it } from 'vitest';

import { requireItems } from '../../../src/editor/required-field';

const REQUIRED =
    'node-red-contrib-home-assistant-websocket/all:editor-components.common.required';

/** A list holding `items`, required as a node editor makes one. */
async function requiredList(items: string[]) {
    const list = document.createElement(
        'ha-ws-editable-list',
    ) as NREditableList<string>;
    list.renderItem = (item, _index, update) =>
        html`<input
            .value=${item}
            @input=${(e: Event) => update((e.target as HTMLInputElement).value)}
        />`;
    document.body.append(list);
    list.createItem = () => 'zone.work';
    list.value = items;
    requireItems(list);
    await list.updateComplete;
    return list;
}

const click = async (list: NREditableList<string>, selector: string) => {
    list.shadowRoot!.querySelector<HTMLButtonElement>(selector)!.click();
    await list.updateComplete;
};

const type = async (list: NREditableList<string>, text: string) => {
    const input = list.shadowRoot!.querySelector('input')!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await list.updateComplete;
};

describe('requireItems', () => {
    beforeEach(() => {
        Object.assign(globalThis, { RED: { _: (id: string) => id } });
        document.body.innerHTML = '';
    });

    it.each([
        ['no rows', [], REQUIRED],
        ['only a blank row', [''], REQUIRED],
        ['only whitespace', [' ', '\t'], REQUIRED],
        ['a value', ['zone.home'], ''],
        ['a value among blanks', ['', 'zone.home'], ''],
    ])('checks a list with %s on open', async (_name, items, error) => {
        const list = await requiredList(items);

        expect(list.error).toBe(error);
        expect(list.required).toBe(true);
    });

    it('checks again when a row is edited', async () => {
        const list = await requiredList(['']);

        await type(list, 'zone.home');
        expect(list.error).toBe('');

        await type(list, ' ');
        expect(list.error).toBe(REQUIRED);
    });

    it('checks again when a row is added or removed', async () => {
        const list = await requiredList(['zone.home']);

        await click(list, '.remove');
        expect(list.error).toBe(REQUIRED);

        await click(list, '.add');
        expect(list.error).toBe('');
    });
});
