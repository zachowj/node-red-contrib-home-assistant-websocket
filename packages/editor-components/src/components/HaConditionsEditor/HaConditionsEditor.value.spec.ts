// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { ConditionType } from '../../utils/condition-types.js';
import type {
    BaseCondition,
    ConditionNode,
    LogicalCondition,
} from '../../utils/condition-utils.js';
import type { HaConditionsEditor } from './HaConditionsEditor.js';

beforeAll(async () => {
    installRedTranslate();
    // jsdom has none, and the listboxes and popovers watch with them
    for (const observer of ['ResizeObserver', 'IntersectionObserver']) {
        vi.stubGlobal(
            observer,
            class {
                observe() {}
                disconnect() {}
            },
        );
    }
    // what an open menu and a paste use and jsdom lacks
    vi.stubGlobal('CSS', { supports: () => false });
    HTMLElement.prototype.showPopover = () => {};
    HTMLElement.prototype.hidePopover = () => {};
    Element.prototype.scrollIntoView = () => {};
    await import('./HaConditionsEditor.js');
});

afterEach(() => {
    document.body.innerHTML = '';
});

const str = (value: string) => ({ value, valueType: 'str' });

const context = (
    value: string,
    extra: Partial<BaseCondition> = {},
): BaseCondition => ({
    condition: 'context',
    property: 'mode',
    propertyType: 'flow',
    operator: 'is',
    values: [str(value)],
    ...extra,
});

const tree = (...conditions: ConditionNode[]): LogicalCondition => ({
    condition: 'and',
    conditions,
});

/** The type events-state registers. */
const trigger: ConditionType = {
    value: 'trigger_entity',
    label: 'Triggering entity',
    fields: [
        {
            type: 'select',
            key: 'state',
            label: 'State',
            options: [
                { value: 'new', label: 'new' },
                { value: 'old', label: 'old' },
            ],
            default: 'new',
        },
        { type: 'property', label: 'Property', default: 'state' },
        { type: 'comparison', cast: true },
    ],
};

async function mount(
    conditions?: ConditionNode,
    props: Partial<HaConditionsEditor> = {},
) {
    const el = document.createElement(
        'ha-ws-conditions-editor',
    ) as HaConditionsEditor;
    Object.assign(el, props);
    el.conditions = conditions;
    const emitted: LogicalCondition[] = [];
    el.addEventListener('conditions-changed', (e) =>
        emitted.push((e as CustomEvent).detail.conditions),
    );
    document.body.append(el);
    await el.updateComplete;
    return { el, emitted };
}

const all = <T extends Element>(el: HaConditionsEditor, selector: string) => [
    ...el.shadowRoot!.querySelectorAll<T>(selector),
];

/** The control of the first field with this label. */
function control<T extends Element>(el: HaConditionsEditor, label: string): T {
    for (const field of all(el, '.condition-field > *')) {
        // a select has a `<label>`; a lib control takes its label as a property
        if ((field as Element & { label?: string }).label === label) {
            return field as T;
        }
        if (
            field.localName === 'label' &&
            field.textContent!.trim() === label
        ) {
            const { htmlFor } = field as HTMLLabelElement;
            const target = el.shadowRoot!.getElementById(htmlFor);
            if (target) return target as unknown as T;
        }
    }
    throw new Error(`no field labelled ${label}`);
}

async function pick(el: HaConditionsEditor, label: string, value: string) {
    const select = control<HTMLSelectElement>(el, label);
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await el.updateComplete;
}

const optionLabels = (el: HaConditionsEditor, label: string) =>
    [...control<HTMLSelectElement>(el, label).options].map((o) =>
        o.textContent!.trim(),
    );

/** As a child component reports what the user typed or picked. */
async function report(
    el: HaConditionsEditor,
    target: Element,
    detail: { value: string; type?: string },
) {
    target.dispatchEvent(new CustomEvent('value-changed', { detail }));
    await el.updateComplete;
}

/** The typed inputs of the values, not those of a property or expression. */
const valueInputs = (el: HaConditionsEditor) =>
    all<HTMLElement & { types: unknown[]; type: string; value: string }>(
        el,
        '.value-row ha-ws-typed-input',
    );

const menu = (el: HaConditionsEditor) =>
    all<HTMLElement & { items: { value: string; label: string }[] }>(
        el,
        'ha-ws-menu',
    )[0];

async function openAddMenu(el: HaConditionsEditor) {
    all<HTMLButtonElement>(el, '[data-picker-anchor]')[0].click();
    await el.updateComplete;
}

async function selectMenu(el: HaConditionsEditor, value: string) {
    menu(el).dispatchEvent(
        new CustomEvent('menu-select', { detail: { value } }),
    );
    await el.updateComplete;
}

async function add(el: HaConditionsEditor, type: string) {
    await openAddMenu(el);
    await selectMenu(el, type);
}

/** The ⋮ menu of the nth button: the root group's is the first. */
async function act(el: HaConditionsEditor, index: number, action: string) {
    all<HTMLButtonElement>(el, '.menu-button')[index].click();
    await el.updateComplete;
    await selectMenu(el, action);
}

describe('ha-ws-conditions-editor value contract', () => {
    const stored = tree(
        {
            condition: 'entity',
            entity: 'light.kitchen',
            property: 'attributes.brightness',
            operator: 'gt',
            values: [{ value: '10', valueType: 'num' }],
            cast: 'number',
        },
        { condition: 'jsonata', expression: '$entity().state = "on"' },
        context('a', { enabled: false }),
        { condition: 'sun', enabled: false },
        context('b', { operator: 'sounds_like', cast: 'date' }),
        context('c', { propertyType: 'msg' }),
        { condition: 'not', enabled: false, conditions: [] },
    );

    it('reads back the tree it was given, without events', async () => {
        const { el, emitted } = await mount(structuredClone(stored));

        expect(el.value).toStrictEqual(stored);
        expect(emitted).toEqual([]);
    });

    it('keeps what it does not know when something else changes', async () => {
        const { el, emitted } = await mount(structuredClone(stored));

        await report(el, valueInputs(el)[0], { type: 'num', value: '20' });

        expect(emitted[0]).toStrictEqual({
            ...stored,
            conditions: [
                {
                    ...stored.conditions[0],
                    values: [{ value: '20', valueType: 'num' }],
                },
                ...stored.conditions.slice(1),
            ],
        });
    });

    it('never emits editor ids', async () => {
        const withIds = {
            id: 'a',
            condition: 'and' as const,
            conditions: [context('a', { id: 'b' })],
        };
        const { el, emitted } = await mount(withIds);

        await report(el, valueInputs(el)[0], { type: 'str', value: 'b' });

        expect(emitted[0]).toStrictEqual(tree(context('b')));
    });

    it('has no value when it was given none and nothing was added', async () => {
        const { el } = await mount();

        expect(el.value).toBeUndefined();
    });

    it('reads a tree set on it before it has rendered again', async () => {
        const { el } = await mount(tree(context('a')));

        el.value = tree(context('b'));

        expect(el.value).toEqual(tree(context('b')));
    });

    it('shows a stored operator and cast it does not know', async () => {
        const { el } = await mount(
            tree(context('a', { operator: 'sounds_like', cast: 'date' })),
        );

        expect(control<HTMLSelectElement>(el, 'Operator').value).toBe(
            'sounds_like',
        );
        expect(control<HTMLSelectElement>(el, 'Cast').value).toBe('date');
    });

    it('keeps a disabled group disabled when it is copied', async () => {
        const { el, emitted } = await mount(
            tree({ condition: 'or', enabled: false, conditions: [] }),
        );

        await act(el, 1, 'copy');
        await act(el, 0, 'paste');

        expect(emitted[0].conditions[1]).toStrictEqual({
            condition: 'or',
            enabled: false,
            conditions: [],
        });
    });
});

describe('ha-ws-conditions-editor condition types', () => {
    it('offers the built-in types, or those the instance is given', async () => {
        const builtins = await mount();
        const own = await mount(undefined, {
            conditionTypes: [trigger, 'jsonata'],
        });

        await openAddMenu(builtins.el);
        await openAddMenu(own.el);

        expect(menu(builtins.el).items.map((i) => i.label)).toEqual([
            'Entity State',
            'Context',
            'JSONata',
        ]);
        expect(menu(own.el).items.map((i) => i.label)).toEqual([
            'Triggering entity',
            'JSONata',
        ]);
    });

    it.each([
        [
            'entity',
            {
                condition: 'entity',
                entity: '',
                property: 'state',
                operator: 'is',
                values: [str('')],
            },
        ],
        [
            'context',
            {
                condition: 'context',
                property: '',
                propertyType: 'flow',
                operator: 'is',
                values: [str('')],
            },
        ],
        ['jsonata', { condition: 'jsonata', expression: '' }],
        [
            'trigger_entity',
            {
                condition: 'trigger_entity',
                state: 'new',
                property: 'state',
                operator: 'is',
                values: [str('')],
            },
        ],
    ])('adds a %s leaf in its stored shape', async (type, leaf) => {
        const { el, emitted } = await mount(tree(), {
            conditionTypes: ['entity', 'context', 'jsonata', trigger],
        });

        await add(el, type);

        expect(emitted).toStrictEqual([tree(leaf)]);
    });

    it('stores the select and the property of a registered type', async () => {
        const { el, emitted } = await mount(tree(), {
            conditionTypes: [trigger],
        });
        await add(el, 'trigger_entity');

        await pick(el, 'State', 'old');
        await report(el, control(el, 'Property'), {
            value: 'attributes.friendly_name',
        });

        expect(emitted.at(-1)!.conditions[0]).toMatchObject({
            state: 'old',
            property: 'attributes.friendly_name',
        });
    });

    it('suggests the properties of the leaf entity on its server', async () => {
        const { el } = await mount(
            tree({
                condition: 'entity',
                entity: 'light.kitchen',
                property: 'state',
                operator: 'is',
                values: [str('on')],
            }),
            { serverId: 'server' },
        );

        expect(control(el, 'Entity')).toMatchObject({ serverId: 'server' });
        expect(control(el, 'Property')).toMatchObject({
            serverId: 'server',
            entityId: 'light.kitchen',
            value: 'state',
        });
    });

    it('stores what is typed as a JSONata expression', async () => {
        const { el, emitted } = await mount(
            tree({ condition: 'jsonata', expression: '' }),
        );

        await report(el, control(el, 'Expression'), {
            type: 'jsonata',
            value: 'true',
        });

        expect(emitted).toStrictEqual([
            tree({ condition: 'jsonata', expression: 'true' }),
        ]);
    });
});

describe('ha-ws-conditions-editor values', () => {
    it('offers the value types of the instance, the first for a new value', async () => {
        const types = ['num', { value: 'entity', label: 'entity' }];
        const { el, emitted } = await mount(tree(), { valueTypes: types });

        await add(el, 'context');

        expect(valueInputs(el)[0].types).toBe(types);
        expect((emitted[0].conditions[0] as BaseCondition).values).toEqual([
            { value: '', valueType: 'num' },
        ]);
    });

    it.each(['is_true', 'is_false'])(
        'stores and shows no values for %s',
        async (operator) => {
            const { el, emitted } = await mount(tree(context('a')));

            await pick(el, 'Operator', operator);

            expect(emitted[0]).toStrictEqual(
                tree(context('a', { operator, values: [] })),
            );
            expect(valueInputs(el)).toHaveLength(0);

            await pick(el, 'Operator', 'is');

            expect(emitted[1]).toStrictEqual(tree(context('')));
        },
    );

    it('has two separate values for between', async () => {
        const { el, emitted } = await mount(tree(context('1')));

        await pick(el, 'Operator', 'between');

        const { values } = emitted[0].conditions[0] as BaseCondition;
        expect(values).toEqual([str('1'), str('')]);
        expect(values![0]).not.toBe(values![1]);
        expect(valueInputs(el)).toHaveLength(2);
    });

    const entityLeaf = (extra: Partial<BaseCondition> = {}) => ({
        condition: 'entity',
        entity: 'light.kitchen',
        property: 'state',
        operator: 'is',
        values: [str('on')],
        ...extra,
    });

    it('stores a cast, and no key for none', async () => {
        const { el, emitted } = await mount(tree(entityLeaf()));

        await act(el, 1, 'addCast');
        await pick(el, 'Cast', 'ha_boolean');
        await pick(el, 'Cast', '');

        expect(emitted[0]).toStrictEqual(
            tree(entityLeaf({ cast: 'ha_boolean' })),
        );
        expect(emitted[1]).toStrictEqual(tree(entityLeaf()));
    });

    const menuValues = async (el: HaConditionsEditor) => {
        all<HTMLButtonElement>(el, '.menu-button')[1].click();
        await el.updateComplete;
        return menu(el).items.map(({ value }) => value);
    };

    it('shows the cast only once it is added from the menu', async () => {
        const { el, emitted } = await mount(tree(entityLeaf()));
        expect(() => control(el, 'Cast')).toThrow();

        await act(el, 1, 'addCast');

        expect(control<HTMLSelectElement>(el, 'Cast').value).toBe('');
        expect(emitted).toEqual([]);
        expect(await menuValues(el)).not.toContain('addCast');
    });

    it('hides the cast again when it is set to none', async () => {
        const { el, emitted } = await mount(
            tree(entityLeaf({ cast: 'number' })),
        );

        await pick(el, 'Cast', '');

        expect(() => control(el, 'Cast')).toThrow();
        expect(emitted).toStrictEqual([tree(entityLeaf())]);
    });

    it('offers no cast for a context value', async () => {
        const { el } = await mount(tree(context('a')));

        expect(() => control(el, 'Cast')).toThrow();
        expect(await menuValues(el)).not.toContain('addCast');
    });

    it('translates the operators', async () => {
        const { el } = await mount(tree(context('a')));

        expect(optionLabels(el, 'Operator')).toEqual([
            'is',
            'is not',
            'greater than',
            'greater than or equal',
            'less than',
            'less than or equal',
            'between',
            'in',
            'not in',
            'contains',
            'starts with',
            'ends with',
            'regex',
            'is true',
            'is false',
        ]);
    });
});

describe('ha-ws-conditions-editor without conditions', () => {
    const groups = (el: HaConditionsEditor) => all(el, '.logical-group-header');
    // without the ⋮ that an earlier test's copy gives the editor, for Paste
    const buttons = (el: HaConditionsEditor) =>
        all<HTMLButtonElement>(el, 'button:not(.menu-button)').map((button) =>
            button.textContent!.trim(),
        );

    it('shows only the Add Condition button', async () => {
        const { el, emitted } = await mount(tree());

        expect(groups(el)).toHaveLength(0);
        expect(buttons(el)).toEqual(['+ Add Condition']);
        expect(el.value).toStrictEqual(tree());
        expect(emitted).toEqual([]);
    });

    it('shows the group once it has a condition', async () => {
        const { el } = await mount(tree());

        await add(el, 'context');

        expect(groups(el)).toHaveLength(1);
    });

    it('returns to the button, with focus, when the last is deleted', async () => {
        const { el } = await mount(tree(context('a')));

        await act(el, 1, 'delete');

        expect(groups(el)).toHaveLength(0);
        expect(el.shadowRoot!.activeElement?.textContent?.trim()).toBe(
            '+ Add Condition',
        );
    });

    it('can still paste what was copied', async () => {
        const { el } = await mount(tree(context('a')));
        await act(el, 1, 'copy');
        await act(el, 1, 'delete');

        await act(el, 0, 'paste');

        expect(el.value).toStrictEqual(tree(context('a')));
    });
});
