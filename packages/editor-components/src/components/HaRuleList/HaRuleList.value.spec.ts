// @vitest-environment jsdom

import type { Rule } from '@ha-websocket/migrations';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NRSelect } from '../NRSelect/NRSelect.js';
import type { NRTypedInput } from '../NRTypedInput/NRTypedInput.js';
import type { HaRuleList } from './HaRuleList.js';

const rule = (changes: Partial<Rule> = {}) =>
    ({
        condition: 'state_object',
        property: 'attributes.name',
        logic: 'is',
        value: ' on ',
        valueType: 'str',
        ...changes,
    }) as Rule;

async function mount(value?: Rule[]) {
    const list = document.createElement('ha-ws-rule-list');
    const changes: Rule[][] = [];
    list.addEventListener('change', (e) =>
        changes.push((e as CustomEvent<{ value: Rule[] }>).detail.value),
    );
    if (value) list.value = value;
    document.body.append(list);
    await list.updateComplete;
    return { list, changes };
}

const controls = <T extends HTMLElement>(list: HaRuleList, tag: string) => [
    ...list.shadowRoot!.querySelectorAll<T>(tag),
];

/** The first row's operator select: a registry rule also has a property one. */
const operator = (list: HaRuleList) =>
    controls<NRSelect>(list, 'ha-ws-select').at(-1)!;

/** As the user picking `value` in the first row's operator select. */
async function pickOperator(list: HaRuleList, value: string) {
    operator(list).dispatchEvent(
        new CustomEvent('value-changed', { detail: { value } }),
    );
    await list.updateComplete;
}

const typedInput = (list: HaRuleList) =>
    controls<NRTypedInput>(list, 'ha-ws-typed-input')[0];

beforeAll(async () => {
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    await import('./HaRuleList.js');
});

beforeEach(() => {
    Object.assign(globalThis, { RED: { _: (id: string) => id } });
    document.body.innerHTML = '';
});

describe('ha-ws-rule-list', () => {
    it('keeps stored rules as they are, and says nothing', async () => {
        const value = [
            rule({ valueType: 'mystery' }),
            rule({ condition: undefined }),
        ];
        const { list, changes } = await mount(value);

        expect(list.value).toBe(value);
        expect(changes).toEqual([]);
    });

    it('adds a rule of each kind, with the first property of a registry', async () => {
        const { list, changes } = await mount();

        for (const button of controls<HTMLButtonElement>(list, '.add')) {
            button.click();
            await list.updateComplete;
        }

        expect(changes.at(-1)).toEqual(
            [
                ['state_object', ''],
                ['device_registry', 'hw_version'],
                ['area_registry', 'aliases'],
                ['floor_registry', 'aliases'],
                ['label_registry', 'description'],
            ].map(([condition, property]) => ({
                condition,
                property,
                logic: 'is',
                value: '',
                valueType: 'str',
            })),
        );
    });

    it('labels the operators of a registry rule', async () => {
        const { list } = await mount([
            rule({ condition: 'device_registry' as Rule['condition'] }),
        ]);

        expect(operator(list).items.map((item) => item.label)).toEqual(
            [
                '==',
                '!=',
                'editor-components.common.comparator.contains',
                'editor-components.ruleList.operator.doesNotContain',
                'editor-components.common.comparator.in',
                'editor-components.common.comparator.not_in',
                'editor-components.common.comparator.starts_with',
                'editor-components.ruleList.operator.isNull',
                'editor-components.ruleList.operator.isNotNull',
            ].map((label) =>
                label.startsWith('editor')
                    ? `node-red-contrib-home-assistant-websocket/all:${label}`
                    : label,
            ),
        );
    });

    it('takes a value type the picked operator allows, keeping the value', async () => {
        const { list } = await mount([rule({ value: '5' })]);

        await pickOperator(list, 'lt');

        expect(list.value[0]).toMatchObject({
            logic: 'lt',
            value: '5',
            valueType: 'num',
        });
    });

    it('keeps a stored type it does not offer when the operator changes', async () => {
        const { list } = await mount([rule({ valueType: 'mystery' })]);

        await pickOperator(list, 'is_not');

        expect(list.value[0].valueType).toBe('mystery');
    });

    it('takes no property with JSONata', async () => {
        const { list } = await mount([rule()]);

        await pickOperator(list, 'jsonata');

        expect(list.value[0]).toMatchObject({
            property: '',
            valueType: 'jsonata',
        });
        expect(typedInput(list).types).toEqual(['jsonata']);
        const property = controls<HTMLElement & { disabled: boolean }>(
            list,
            'ha-ws-property-combobox',
        )[0];
        expect(property.disabled).toBe(true);
    });

    it('keeps the value and type the user enters', async () => {
        const { list, changes } = await mount([rule()]);

        typedInput(list).dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { type: 'num', value: '3' },
            }),
        );

        expect(changes.at(-1)).toEqual([
            rule({ value: '3', valueType: 'num' }),
        ]);
    });

    it('passes the server to the rows', async () => {
        const { list } = await mount([rule()]);

        list.setAttribute('server-id', 'server-1');
        await list.updateComplete;

        expect(
            controls<HTMLElement & { serverId: string }>(
                list,
                'ha-ws-property-combobox',
            )[0].serverId,
        ).toBe('server-1');
    });

    const enter = async (list: HaRuleList, tag: string, value: string) => {
        controls(list, tag)[0].dispatchEvent(
            new CustomEvent('value-changed', { detail: { value } }),
        );
        await list.updateComplete;
    };

    it('takes the property the user types for an entity', async () => {
        const { list } = await mount([rule()]);

        await enter(list, 'ha-ws-property-combobox', 'state');

        expect(list.value[0].property).toBe('state');
    });

    it('takes the property the user picks from a registry', async () => {
        const { list } = await mount([
            rule({ condition: 'area_registry' as Rule['condition'] }),
        ]);
        expect(typedInput(list).types?.[0]).toBe('str');

        await enter(list, 'ha-ws-select', 'area_id');

        expect(list.value[0].property).toBe('area_id');
    });

    it('takes no property typed under JSONata', async () => {
        const { list, changes } = await mount([
            rule({ logic: 'jsonata', property: '' }),
        ]);

        await enter(list, 'ha-ws-property-combobox', 'state');

        expect(list.value[0].property).toBe('');
        expect(changes).toEqual([]);
    });

    it('offers no property for a condition of no known kind', async () => {
        const { list } = await mount([
            rule({ condition: 'mystery' as Rule['condition'] }),
        ]);

        expect(controls<NRSelect>(list, 'ha-ws-select')[0].items).toEqual([]);
    });

    it('ignores a late edit from a removed row', async () => {
        const { list, changes } = await mount([rule()]);
        const [property] = controls(list, 'ha-ws-property-combobox');
        controls<HTMLButtonElement>(list, '.remove')[0].click();
        await list.updateComplete;

        property.dispatchEvent(
            new CustomEvent('value-changed', { detail: { value: 'state' } }),
        );

        expect(list.value).toEqual([]);
        expect(changes).toHaveLength(1);
    });

    it.each(['includes', 'does_not_include', 'starts_with', 'in_group'])(
        'offers no number, boolean or regex to match with %s',
        async (logic) => {
            const { list } = await mount([rule({ logic })]);

            const types = typedInput(list).types;
            expect(types?.[0]).toBe('str');
            for (const type of ['num', 'bool', 're'])
                expect(types).not.toContain(type);
        },
    );
});
