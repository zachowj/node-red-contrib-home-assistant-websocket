// @vitest-environment jsdom

import type { Constraint } from '@ha-websocket/migrations';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NRSelect } from '../NRSelect/NRSelect.js';
import type { HaStateConstraintList } from './HaStateConstraintList.js';

const stored = {
    targetType: 'entity_id',
    targetValue: 'sensor.a',
    propertyType: 'previous_state',
    propertyValue: 'old_state.state',
    comparatorType: 'is',
    comparatorValueDatatype: 'str',
    comparatorValue: ' on ',
} as Constraint;

async function mount(value?: Constraint[]) {
    const list = document.createElement('ha-ws-state-constraint-list');
    const changes: Constraint[][] = [];
    list.addEventListener('change', (e) =>
        changes.push((e as CustomEvent<{ value: Constraint[] }>).detail.value),
    );
    if (value) list.value = value;
    document.body.append(list);
    await list.updateComplete;
    return { list, changes };
}

const controls = <T extends HTMLElement>(
    list: HaStateConstraintList,
    tag: string,
) => [...list.shadowRoot!.querySelectorAll<T>(tag)];

/** As the user picking `value` in the row's select at `index`. */
async function pick(list: HaStateConstraintList, index: number, value: string) {
    controls(list, 'ha-ws-select')[index].dispatchEvent(
        new CustomEvent('value-changed', { detail: { value } }),
    );
    await list.updateComplete;
}

beforeAll(async () => {
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    await import('./HaStateConstraintList.js');
});

beforeEach(() => {
    Object.assign(globalThis, { RED: { _: (id: string) => id } });
    document.body.innerHTML = '';
});

describe('ha-ws-state-constraint-list', () => {
    it('keeps a stored condition as it is, and says nothing', async () => {
        const value = [stored];
        const { list, changes } = await mount(value);

        expect(list.value).toBe(value);
        expect(changes).toEqual([]);
        const [, propertyType] = controls<NRSelect>(list, 'ha-ws-select');
        // still named where it isn't offered
        expect(propertyType.items.map((item) => item.value)).toEqual([
            'current_state',
            'previous_state',
            'property',
        ]);
    });

    it('adds a condition on the current state of this entity', async () => {
        const { list, changes } = await mount();

        list.shadowRoot!.querySelector<HTMLButtonElement>('.add')!.click();

        expect(changes).toEqual([
            [
                {
                    targetType: 'this_entity',
                    targetValue: '',
                    propertyType: 'current_state',
                    propertyValue: 'new_state.state',
                    comparatorType: 'is',
                    comparatorValueDatatype: 'str',
                    comparatorValue: '',
                },
            ],
        ]);
    });

    it('drops previous state with another target, and the target with this entity', async () => {
        const { list } = await mount([stored]);

        await pick(list, 0, 'this_entity');
        expect(list.value[0]).toMatchObject({
            targetValue: '',
            propertyType: 'previous_state',
        });
        await pick(list, 0, 'entity_id');
        expect(list.value[0]).toMatchObject({
            propertyType: 'current_state',
            propertyValue: '',
        });
    });

    it('takes a value type the picked comparator allows', async () => {
        const { list } = await mount([stored]);

        await pick(list, 2, 'gt');

        expect(list.value[0].comparatorValueDatatype).toBe('num');
    });

    it('passes the server to the rows', async () => {
        const { list } = await mount([stored]);

        list.setAttribute('server-id', 'server-1');
        await list.updateComplete;

        for (const tag of [
            'ha-ws-entity-selector',
            'ha-ws-property-combobox',
        ]) {
            expect(
                controls<HTMLElement & { serverId: string }>(list, tag)[0]
                    .serverId,
            ).toBe('server-1');
        }
    });

    const enter = async (
        list: HaStateConstraintList,
        tag: string,
        detail: Record<string, unknown>,
    ) => {
        controls(list, tag)[0].dispatchEvent(
            new CustomEvent('value-changed', { detail }),
        );
        await list.updateComplete;
    };

    it('keeps what the user enters in a row', async () => {
        const { list } = await mount([stored]);

        await enter(list, 'ha-ws-entity-selector', { value: 'sensor.b' });
        await enter(list, 'ha-ws-property-combobox', {
            value: 'attributes.id',
        });
        await enter(list, 'ha-ws-typed-input', { type: 'num', value: '3' });

        expect(list.value[0]).toMatchObject({
            targetValue: 'sensor.b',
            propertyValue: 'attributes.id',
            comparatorValueDatatype: 'num',
            comparatorValue: '3',
        });
    });

    it.each([
        ['previous_state', 'property', ''],
        ['property', 'current_state', ''],
        ['property', 'property', 'attributes.id'],
    ])('from %s to %s leaves the path %j', async (from, to, path) => {
        const { list } = await mount([
            {
                ...stored,
                propertyType: from,
                propertyValue: 'attributes.id',
            } as Constraint,
        ]);

        await pick(list, 1, to);

        expect(list.value[0]).toMatchObject({
            propertyType: to,
            propertyValue: path,
        });
    });

    it('keeps the property with another target, unless previous state', async () => {
        const { list } = await mount([
            { ...stored, targetType: 'this_entity', propertyType: 'property' },
        ] as Constraint[]);

        await pick(list, 0, 'entity_id');

        expect(list.value[0]).toMatchObject({
            propertyType: 'property',
            propertyValue: 'old_state.state',
        });
    });

    it('ignores a late edit from a removed row', async () => {
        const { list, changes } = await mount([stored]);
        const [target] = controls(list, 'ha-ws-entity-selector');
        controls<HTMLButtonElement>(list, '.remove')[0].click();
        await list.updateComplete;

        target.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: 'sensor.b' },
            }),
        );

        expect(list.value).toEqual([]);
        expect(changes).toHaveLength(1);
    });
});
