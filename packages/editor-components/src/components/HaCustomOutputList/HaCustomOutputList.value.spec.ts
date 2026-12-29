// @vitest-environment jsdom

import type { CustomOutput } from '@ha-websocket/migrations';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NREditableList } from '../NREditableList/NREditableList.js';
import type { HaCustomOutputList } from './HaCustomOutputList.js';

const output = (comparatorValue: string) =>
    ({
        messageType: 'default',
        messageValue: '',
        messageValueType: 'json',
        comparatorPropertyType: 'current_state',
        comparatorPropertyValue: 'new_state.state',
        comparatorType: 'is',
        comparatorValue,
        comparatorValueDataType: 'str',
    }) as CustomOutput;

async function mount(value: CustomOutput[]) {
    const list = document.createElement('ha-ws-custom-output-list');
    const changes: CustomOutput[][] = [];
    list.addEventListener('change', (e) =>
        changes.push(
            (e as CustomEvent<{ value: CustomOutput[] }>).detail.value,
        ),
    );
    list.value = value;
    document.body.append(list);
    await list.updateComplete;
    const rows = list.shadowRoot!.querySelector<NREditableList>(
        'ha-ws-editable-list',
    )!;
    await rows.updateComplete;
    return { list, rows, changes };
}

async function click(rows: NREditableList, selector: string, index = 0) {
    rows.shadowRoot!.querySelectorAll<HTMLButtonElement>(selector)[
        index
    ].click();
    await rows.updateComplete;
}

async function moveDown(rows: NREditableList, index: number) {
    rows.shadowRoot!.querySelectorAll('.handle')[index].dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true }),
    );
    await rows.updateComplete;
}

const values = (list: HaCustomOutputList) =>
    list.value.map((o) => o.comparatorValue);

beforeAll(async () => {
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    await import('./HaCustomOutputList.js');
});

beforeEach(() => {
    Object.assign(globalThis, { RED: { _: (id: string) => id } });
    document.body.innerHTML = '';
});

describe('ha-ws-custom-output-list', () => {
    it('keeps stored outputs on their ports, and says nothing', async () => {
        const value = [output('a'), output('b')];
        const { list, changes } = await mount(value);

        expect(list.value).toBe(value);
        expect(list.portMap).toEqual({ 0: 0, 1: 1, 2: 2, 3: 3 });
        expect(changes).toEqual([]);
    });

    it('has a port map as soon as it has a value', () => {
        const list = document.createElement('ha-ws-custom-output-list');
        list.value = [output('a')];

        expect(list.portMap).toEqual({ 0: 0, 1: 1, 2: 2 });
    });

    it('moves a port with its output through reorder, remove and add', async () => {
        const { list, rows, changes } = await mount([output('a'), output('b')]);

        await moveDown(rows, 0);
        expect(values(list)).toEqual(['b', 'a']);
        expect(list.portMap).toEqual({ 0: 0, 1: 1, 2: 3, 3: 2 });

        await click(rows, '.remove', 1);
        expect(list.portMap).toEqual({ 0: 0, 1: 1, 2: -1, 3: 2 });

        await click(rows, '.add');
        expect(values(list)).toEqual(['b', '']);
        expect(list.portMap).toEqual({ 0: 0, 1: 1, 2: -1, 3: 2, 4: 3 });
        expect(changes.at(-1)).toBe(list.value);
        expect(changes).toHaveLength(3);
    });

    it('adds an output that is always sent', async () => {
        const { list, rows } = await mount([]);

        await click(rows, '.add');

        expect(list.value).toEqual([
            {
                messageType: 'default',
                messageValue: '',
                messageValueType: 'json',
                comparatorPropertyType: 'always',
                comparatorPropertyValue: '',
                comparatorType: 'is',
                comparatorValue: '',
                comparatorValueDataType: 'str',
            },
        ]);
    });

    it('starts over on the ports of a new value', async () => {
        const { list, rows } = await mount([output('a'), output('b')]);
        await click(rows, '.remove');

        list.value = [output('c')];

        expect(list.portMap).toEqual({ 0: 0, 1: 1, 2: 2 });
    });

    const controls = <T extends HTMLElement>(
        rows: NREditableList,
        selector: string,
    ) => [...rows.shadowRoot!.querySelectorAll<T>(selector)];

    async function enter(
        rows: NREditableList,
        control: HTMLElement,
        detail: Record<string, unknown>,
    ) {
        control.dispatchEvent(new CustomEvent('value-changed', { detail }));
        await rows.updateComplete;
    }

    it('keeps what the user enters in a row', async () => {
        const { list, rows } = await mount([output('a')]);
        const selects = () => controls(rows, 'ha-ws-select');
        const inputs = () => controls(rows, 'ha-ws-typed-input');

        await enter(rows, selects()[0], { value: 'custom' });
        await enter(rows, inputs()[0], { type: 'str', value: 'hi' });
        await enter(rows, selects()[1], { value: 'property' });
        await enter(rows, controls(rows, 'ha-ws-property-combobox')[0], {
            value: 'attributes.friendly_name',
        });
        await enter(rows, selects()[2], { value: 'gt' });
        await enter(rows, inputs()[1], { type: 'num', value: '3' });

        expect(list.value).toEqual([
            {
                messageType: 'custom',
                messageValue: 'hi',
                messageValueType: 'str',
                comparatorPropertyType: 'property',
                comparatorPropertyValue: 'attributes.friendly_name',
                comparatorType: 'gt',
                comparatorValue: '3',
                comparatorValueDataType: 'num',
            },
        ]);
    });

    it.each([
        ['current_state', 'previous_state', ''],
        ['current_state', 'property', ''],
        ['property', 'current_state', ''],
        ['property', 'always', ''],
        ['property', 'property', 'attributes.id'],
    ])('from %s to %s leaves the path %j', async (from, to, path) => {
        const { list, rows } = await mount([
            {
                ...output('a'),
                comparatorPropertyType: from,
                comparatorPropertyValue: 'attributes.id',
            } as CustomOutput,
        ]);

        await enter(rows, controls(rows, 'ha-ws-select')[1], {
            value: to,
        });

        expect(list.value[0].comparatorPropertyValue).toBe(path);
    });

    it('ignores a late edit from a removed row', async () => {
        const { list, rows, changes } = await mount([output('a')]);
        const [messageType] = controls(rows, 'ha-ws-select');
        await click(rows, '.remove');
        await list.updateComplete;

        await enter(rows, messageType, { value: 'custom' });

        expect(list.value).toEqual([]);
        expect(changes).toHaveLength(1);
    });

    it.each([
        ['nothing', undefined],
        ['text', 'abc'],
    ])('shows no rows for a value of %s', async (_, value) => {
        const { rows } = await mount(value as unknown as CustomOutput[]);

        expect(controls(rows, '.row')).toEqual([]);
    });

    it('keeps a value set before the element is defined', async () => {
        const list = document.createElement(
            'ha-ws-custom-output-list-late',
        ) as HaCustomOutputList;
        const value = [output('a')];
        list.value = value;
        document.body.append(list);
        const { HaCustomOutputList } = await import('./HaCustomOutputList.js');
        customElements.define(
            'ha-ws-custom-output-list-late',
            class extends HaCustomOutputList {},
        );

        expect(list.value).toBe(value);
    });
});
