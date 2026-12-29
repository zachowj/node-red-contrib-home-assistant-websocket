// @vitest-environment jsdom
import { html } from 'lit';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { NREditableList } from './NREditableList.js';

beforeAll(() => installRedTranslate());
afterEach(() => {
    document.body.innerHTML = '';
});

const create = () => {
    const el = document.createElement(
        'ha-ws-editable-list',
    ) as NREditableList<string>;
    const events: unknown[] = [];
    el.addEventListener('change', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    return { el, events };
};

const renderInput = (
    item: string,
    _index: number,
    update: (item: string) => void,
) =>
    html`<input
        .value=${item}
        @change=${(e: Event) => update((e.target as HTMLInputElement).value)}
    />`;

const inputs = (el: Element) => [...el.shadowRoot!.querySelectorAll('input')];

describe('ha-ws-editable-list value contract', () => {
    // runs first: the element must not be defined yet
    it('keeps a value set before it is defined, without events', async () => {
        const { el, events } = create();
        document.body.append(el);
        el.renderItem = renderInput;
        el.value = ['early'];
        expect(customElements.get('ha-ws-editable-list')).toBeUndefined();

        await import('./NREditableList.js');
        await el.updateComplete;

        expect(el.value).toEqual(['early']);
        expect(inputs(el).map((i) => i.value)).toEqual(['early']);
        expect(events).toEqual([]);
    });

    it('is an empty array until set', async () => {
        const { el, events } = create();
        document.body.append(el);
        await el.updateComplete;

        expect(el.value).toEqual([]);
        expect(events).toEqual([]);
    });

    it('reads back exactly what was set: no trimming, deduping or keys', async () => {
        const { el, events } = create();
        el.renderItem = renderInput;
        document.body.append(el);
        el.value = [' a ', '', ' a '];
        await el.updateComplete;

        expect(el.value).toEqual([' a ', '', ' a ']);
        expect(events).toEqual([]);
    });

    it.each([undefined, '', null])(
        'shows no rows for %j, and reads it back',
        async (value) => {
            const { el, events } = create();
            el.renderItem = renderInput;
            document.body.append(el);
            el.value = ['a'];
            await el.updateComplete;
            el.value = value as unknown as string[];
            await el.updateComplete;

            expect(inputs(el)).toEqual([]);
            expect(el.value).toBe(value);
            expect(events).toEqual([]);
        },
    );

    it('rebuilds the rows when the node editor sets a new value', async () => {
        const { el, events } = create();
        el.renderItem = renderInput;
        document.body.append(el);
        el.value = ['a', 'b'];
        await el.updateComplete;
        el.value = ['c'];
        await el.updateComplete;

        expect(inputs(el).map((i) => i.value)).toEqual(['c']);
        expect(events).toEqual([]);
    });

    it('fires one change with the new array when a row updates its item', async () => {
        const { el, events } = create();
        el.renderItem = renderInput;
        document.body.append(el);
        const before = ['a', 'b'];
        el.value = before;
        await el.updateComplete;

        const second = inputs(el)[1];
        second.value = 'B';
        second.dispatchEvent(new Event('change', { bubbles: true }));
        await el.updateComplete;

        expect(events).toEqual([['a', 'B']]);
        expect(el.value).toEqual(['a', 'B']);
        expect(before).toEqual(['a', 'b']);
        expect(inputs(el)[1]).toBe(second);
    });

    it('adds a new item from createItem and removes a row', async () => {
        const { el, events } = create();
        el.renderItem = renderInput;
        el.createItem = () => 'new';
        document.body.append(el);
        el.value = ['a', 'b'];
        await el.updateComplete;
        const b = inputs(el)[1];

        el.shadowRoot!.querySelector<HTMLButtonElement>('.add')!.click();
        await el.updateComplete;
        el.shadowRoot!.querySelector<HTMLButtonElement>('.remove')!.click();
        await el.updateComplete;

        expect(events).toEqual([
            ['a', 'b', 'new'],
            ['b', 'new'],
        ]);
        // the surviving row keeps its DOM
        expect(inputs(el)[0]).toBe(b);
    });

    it('ignores a late update from a removed row', async () => {
        const { el, events } = create();
        const updates: ((item: string) => void)[] = [];
        el.renderItem = (item, _index, update) => {
            updates.push(update);
            return html`${item}`;
        };
        document.body.append(el);
        el.value = ['a'];
        await el.updateComplete;

        el.shadowRoot!.querySelector<HTMLButtonElement>('.remove')!.click();
        updates[0]('late');

        expect(events).toEqual([[]]);
        expect(el.value).toEqual([]);
    });

    it('shows the empty state only without rows', async () => {
        const { el } = create();
        el.renderItem = renderInput;
        document.body.append(el);
        await el.updateComplete;
        const empty = () =>
            el.shadowRoot!.querySelector('.empty')?.textContent?.trim();

        expect(empty()).toBe('No items');
        el.value = ['a'];
        await el.updateComplete;
        expect(empty()).toBeUndefined();
    });

    it('marks the list and shows the error only while it has one', async () => {
        const { el, events } = create();
        document.body.append(el);
        await el.updateComplete;
        const list = el.shadowRoot!.querySelector('ol')!;
        const state = () => ({
            invalid: list.getAttribute('aria-invalid'),
            describedBy: list.getAttribute('aria-describedby'),
            error: el.shadowRoot!.querySelector('#error')?.textContent,
        });
        const none = { invalid: null, describedBy: null, error: undefined };

        expect(state()).toEqual(none);
        expect(list.getAttribute('aria-required')).toBeNull();

        el.error = 'Required';
        el.required = true;
        await el.updateComplete;
        expect(state()).toEqual({
            invalid: 'true',
            describedBy: 'error',
            error: 'Required',
        });
        expect(list.getAttribute('aria-required')).toBe('true');

        el.error = '';
        await el.updateComplete;
        expect(state()).toEqual(none);
        expect(events).toEqual([]);
    });

    it('passes its server to each row, again when it changes', async () => {
        const { el, events } = create();
        el.renderItem = (_item, _index, _update, serverId) =>
            html`<span>${serverId}</span>`;
        el.value = ['a', 'b'];
        el.serverId = 'one';
        document.body.append(el);
        await el.updateComplete;
        const rows = () =>
            [
                ...el.shadowRoot!.querySelectorAll(
                    'li span:not([aria-hidden])',
                ),
            ].map((span) => span.textContent);
        expect(rows()).toEqual(['one', 'one']);

        el.serverId = 'two';
        await el.updateComplete;

        expect(rows()).toEqual(['two', 'two']);
        expect(events).toEqual([]);
    });
});
