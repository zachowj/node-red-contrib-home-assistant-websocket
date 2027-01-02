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
    it.each([
        ['no operator', undefined],
        ['an unknown operator', 'sounds_like'],
    ])('adds no value row for %s and no values', async (_, operator) => {
        const stored = tree(context('a', { operator, values: [] }));
        const { el, emitted } = await mount(structuredClone(stored));

        expect(valueInputs(el)).toHaveLength(0);
        expect(el.value).toStrictEqual(stored);
        expect(emitted).toEqual([]);
    });

    it('offers the value types of the instance, the first for a new value', async () => {
        const types = ['num', { value: 'entity', label: 'entity' }];
        const { el, emitted } = await mount(tree(), { valueTypes: types });

        await add(el, 'context');

        expect(valueInputs(el)[0].types).toBe(types);
        expect((emitted[0].conditions[0] as BaseCondition).values).toEqual([
            { value: '', valueType: 'num' },
        ]);
    });

    it.each(['is_true', 'is_false', 'is_null', 'is_not_null'])(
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

    it('keeps every value for an operator that takes a list', async () => {
        const values = [str('a'), str('b')];
        const { el, emitted } = await mount(
            tree(context('a', { operator: 'between', values })),
        );

        await pick(el, 'Operator', 'in');

        expect(emitted[0]).toStrictEqual(
            tree(context('a', { operator: 'in', values })),
        );
        expect(valueInputs(el)).toHaveLength(2);
    });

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

    it.each(['is_null', 'is_not_null'])(
        'hides the cast, and keeps it, for %s',
        async (operator) => {
            const { el, emitted } = await mount(
                tree(entityLeaf({ cast: 'number' })),
            );

            await pick(el, 'Operator', operator);

            expect(() => control(el, 'Cast')).toThrow();
            expect(await menuValues(el)).not.toContain('addCast');
            expect(emitted[0].conditions[0]).toMatchObject({ cast: 'number' });
        },
    );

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
            'does not contain',
            'starts with',
            'ends with',
            'regex',
            'is true',
            'is false',
            'is null',
            'is not null',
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

/** Without ids, as the editor emits and stores them */
const strip = (n: ConditionNode): unknown => {
    const { id: _id, ...rest } = n as ConditionNode & { id?: string };
    return 'conditions' in rest
        ? {
              ...rest,
              conditions: (rest as LogicalCondition).conditions.map(strip),
          }
        : rest;
};
const ids = (n: ConditionNode): string[] => [
    n.id as string,
    ...('conditions' in n ? n.conditions.flatMap(ids) : []),
];

describe('ha-ws-conditions-editor clipboard', () => {
    // ⋮ buttons in order: 0 root, then each condition, depth first
    const nested = () =>
        tree(
            context('a'),
            {
                condition: 'or',
                conditions: [context('b'), context('c')],
            },
            context('d'),
        );
    // [root, a, or-group, b, c, d]
    const props = (el: HaConditionsEditor) =>
        (
            (el.value as LogicalCondition).conditions as (BaseCondition &
                LogicalCondition)[]
        ).map((c) => c.values?.[0].value ?? c.conditions.map(strip));

    it('duplicates a condition right after itself, with a new id', async () => {
        const { el, emitted } = await mount(nested());

        await act(el, 1, 'duplicate');

        expect(
            (el.value as LogicalCondition).conditions.map(
                (c) => (c as BaseCondition).values?.[0].value ?? 'group',
            ),
        ).toEqual(['a', 'a', 'group', 'd']);
        expect(emitted).toHaveLength(1);
        const internal = (
            el as unknown as { _internalConditions: LogicalCondition }
        )._internalConditions;
        const all2 = ids(internal);
        expect(new Set(all2).size).toBe(all2.length);
    });

    it('duplicates a whole group with fresh ids for its children', async () => {
        const { el } = await mount(nested());

        await act(el, 2, 'duplicate');

        const { conditions } = el.value as LogicalCondition;
        expect(conditions).toHaveLength(4);
        expect(strip(conditions[1])).toEqual(strip(conditions[2]));
        const internal = (
            el as unknown as { _internalConditions: LogicalCondition }
        )._internalConditions;
        const all2 = ids(internal);
        expect(new Set(all2).size).toBe(all2.length);
    });

    it('pastes a copy after a condition, at the same depth', async () => {
        const { el } = await mount(nested());
        await act(el, 1, 'copy'); // a

        await act(el, 4, 'paste'); // after c, inside the or group

        const group = (el.value as LogicalCondition)
            .conditions[1] as LogicalCondition;
        expect(
            group.conditions.map((c) => (c as BaseCondition).values?.[0].value),
        ).toEqual(['b', 'c', 'a']);
        expect((el.value as LogicalCondition).conditions).toHaveLength(3);
    });

    it('pastes into a group when the group is the target', async () => {
        const { el } = await mount(nested());
        await act(el, 5, 'copy'); // d

        await act(el, 2, 'paste'); // onto the or group

        const group = (el.value as LogicalCondition)
            .conditions[1] as LogicalCondition;
        expect(group.conditions).toHaveLength(3);
        expect((group.conditions[2] as BaseCondition).values?.[0].value).toBe(
            'd',
        );
    });

    it('pastes into the root from the root menu', async () => {
        const { el } = await mount(nested());
        await act(el, 3, 'copy'); // b

        await act(el, 0, 'paste');

        const { conditions } = el.value as LogicalCondition;
        expect(conditions).toHaveLength(4);
        expect((conditions[3] as BaseCondition).values?.[0].value).toBe('b');
    });

    it('pastes a copied group with new ids, leaving the original ids alone', async () => {
        const { el } = await mount(nested());
        await act(el, 2, 'copy');
        await act(el, 0, 'paste');

        const { conditions } = el.value as LogicalCondition;
        expect(conditions).toHaveLength(4);
        expect(strip(conditions[3])).toEqual(strip(conditions[1]));
        const internal = (
            el as unknown as { _internalConditions: LogicalCondition }
        )._internalConditions;
        const all2 = ids(internal);
        expect(new Set(all2).size).toBe(all2.length);
    });

    it('cuts a condition out and pastes it elsewhere', async () => {
        const { el } = await mount(nested());
        await act(el, 1, 'cut'); // a
        expect(props(el)).toHaveLength(2);

        // after the cut: [root, or-group, b, c, d]
        await act(el, 2, 'paste'); // after b, inside the group

        const { conditions } = el.value as LogicalCondition;
        expect(conditions).toHaveLength(2);
        expect(
            (conditions[0] as LogicalCondition).conditions.map(
                (c) => (c as BaseCondition).values?.[0].value,
            ),
        ).toEqual(['b', 'a', 'c']);
    });

    it('offers paste in another editor, as the clipboard is shared', async () => {
        const first = await mount(nested());
        await act(first.el, 1, 'copy');
        document.body.innerHTML = '';

        const second = await mount(tree(context('z')));
        await act(second.el, 0, 'paste');

        expect(
            (second.el.value as LogicalCondition).conditions.map(
                (c) => (c as BaseCondition).values?.[0].value,
            ),
        ).toEqual(['z', 'a']);
    });
});

describe('ha-ws-conditions-editor fields and buttons', () => {
    const button = (el: HaConditionsEditor, text: string) =>
        all<HTMLButtonElement>(el, 'button').find(
            (b) => b.textContent!.trim() === text,
        )!;

    const click = async (el: HaConditionsEditor, target: HTMLElement) => {
        target.click();
        await el.updateComplete;
    };

    it('adds an empty AND group with Add Group', async () => {
        const { el, emitted } = await mount(tree(context('a')));

        await click(el, button(el, '+ Add Group'));

        expect(emitted[0]).toStrictEqual(
            tree(context('a'), { condition: 'and', conditions: [] }),
        );
    });

    it('stores the group operator picked', async () => {
        const { el, emitted } = await mount(tree(context('a')));
        const select = all<HTMLSelectElement>(
            el,
            'select[aria-label="Group operator"]',
        )[0];

        select.value = 'or';
        select.dispatchEvent(new Event('change'));
        await el.updateComplete;

        expect(emitted[0]).toStrictEqual({
            condition: 'or',
            conditions: [context('a')],
        });
    });

    it('stores a picked entity, and nothing for the same one', async () => {
        const leaf = {
            condition: 'entity',
            entity: 'light.kitchen',
            property: 'state',
            operator: 'is',
            values: [str('on')],
        };
        const { el, emitted } = await mount(tree(leaf));

        await report(el, control(el, 'Entity'), { value: 'light.kitchen' });
        expect(emitted).toEqual([]);

        await report(el, control(el, 'Entity'), { value: 'light.hall' });
        expect(emitted[0]).toStrictEqual(
            tree({ ...leaf, entity: 'light.hall' }),
        );
    });

    it('stores the property of a context condition with its type', async () => {
        const { el, emitted } = await mount(tree(context('a')));

        await report(el, control(el, 'Property'), {
            type: 'global',
            value: 'other',
        });

        expect(emitted[0]).toStrictEqual(
            tree(context('a', { property: 'other', propertyType: 'global' })),
        );
    });

    it('focuses the typed input of a label that is clicked', async () => {
        const { el } = await mount(tree(context('a')));
        const label = all<HTMLLabelElement>(
            el,
            '.condition-field > label',
        ).find((l) => l.textContent!.trim() === 'Property')!;
        const input = label.nextElementSibling as HTMLElement;
        const focus = vi.spyOn(input, 'focus');

        label.click();

        expect(focus).toHaveBeenCalledOnce();
    });

    it('adds and removes the values of an operator that takes many', async () => {
        const { el, emitted } = await mount(
            tree(context('a', { operator: 'in' })),
        );

        await click(el, button(el, '+ Add Value'));
        expect((emitted[0].conditions[0] as BaseCondition).values).toEqual([
            str('a'),
            str(''),
        ]);

        await click(
            el,
            all<HTMLButtonElement>(el, 'button[aria-label="Remove value"]')[0],
        );
        expect((emitted[1].conditions[0] as BaseCondition).values).toEqual([
            str(''),
        ]);
    });

    it('shows no control for a choice of one, and stores it', async () => {
        const currentOnly: ConditionType = {
            ...trigger,
            fields: [
                {
                    type: 'select',
                    key: 'state',
                    label: 'State',
                    options: [{ value: 'new', label: 'new' }],
                },
                { type: 'property', label: 'Property', default: 'state' },
                { type: 'comparison' },
            ],
        };
        const { el, emitted } = await mount(undefined, {
            conditionTypes: [currentOnly],
        });

        await click(el, button(el, '+ Add Condition'));
        el.shadowRoot!.querySelector('ha-ws-menu')!.dispatchEvent(
            new CustomEvent('menu-select', {
                detail: { value: 'trigger_entity' },
            }),
        );
        await el.updateComplete;

        expect(emitted.at(-1)!.conditions[0]).toMatchObject({ state: 'new' });
        expect(
            all(el, '.condition-field > label').map((l) =>
                l.textContent!.trim(),
            ),
        ).not.toContain('State');
    });
});

describe('ha-ws-conditions-editor with get entities types', () => {
    const getEntities = async (...conditions: ConditionNode[]) => {
        const { getEntitiesConditionTypes, GET_ENTITIES_VALUE_TYPES } =
            await import('../../utils/condition-types.js');
        return mount(tree(...conditions), {
            conditionTypes: getEntitiesConditionTypes(),
            valueTypes: GET_ENTITIES_VALUE_TYPES,
        });
    };

    const optionValues = (el: HaConditionsEditor, label: string) =>
        [...control<HTMLSelectElement>(el, label).options].map((o) => o.value);

    const valueTypesOffered = (el: HaConditionsEditor) =>
        valueInputs(el)[0].types.map((type) =>
            typeof type === 'string' ? type : (type as { value: string }).value,
        );

    const registry = (
        condition: string,
        extra: Partial<BaseCondition> = {},
    ): BaseCondition => ({
        condition,
        property: 'name',
        operator: 'is',
        values: [str('Kitchen')],
        ...extra,
    });

    it('offers the types in the order get entities lists them', async () => {
        const { el } = await getEntities();

        await openAddMenu(el);

        expect(menu(el).items.map((item) => item.label)).toEqual([
            'Entity being tested',
            'Device',
            'Area',
            'Floor',
            'Label',
            'Entity State',
            'JSONata',
        ]);
    });

    it.each([
        [
            'device',
            [
                'hw_version',
                'id',
                'manufacturer',
                'model',
                'model_id',
                'name',
                'name_by_user',
                'serial_number',
                'sw_version',
            ],
        ],
        ['area', ['aliases', 'area_id', 'name']],
        ['floor', ['aliases', 'floor_id', 'level', 'name']],
        ['label', ['description', 'label_id', 'name']],
    ])('adds a %s condition with its own lists', async (type, properties) => {
        const { el, emitted } = await getEntities();

        await add(el, type);

        const isList = properties[0] === 'aliases';
        expect(emitted.at(-1)!.conditions).toStrictEqual([
            {
                condition: type,
                property: properties[0],
                operator: isList ? 'in' : 'is',
                values: [str('')],
            },
        ]);
        expect(optionValues(el, 'Property')).toEqual(properties);
        expect(optionValues(el, 'Operator')).toEqual(
            isList
                ? ['in', 'not_in']
                : [
                      'is',
                      'is_not',
                      'contains',
                      'does_not_contain',
                      'in',
                      'not_in',
                      'starts_with',
                      'is_null',
                      'is_not_null',
                  ],
        );
        expect(valueTypesOffered(el)).toEqual([
            'str',
            'jsonata',
            'msg',
            'flow',
            'global',
            'entity',
        ]);
    });

    const aliases = (extra: Partial<BaseCondition> = {}) =>
        registry('area', { property: 'aliases', operator: 'in', ...extra });

    it('offers a list property only what can match it', async () => {
        const { el } = await getEntities(aliases());

        expect(optionValues(el, 'Operator')).toEqual(['in', 'not_in']);
    });

    const text = [
        'is',
        'is_not',
        'contains',
        'does_not_contain',
        'in',
        'not_in',
        'starts_with',
    ];
    const nullable = [...text, 'is_null', 'is_not_null'];

    it.each([
        ['device', 'id', text],
        ['device', 'name', nullable],
        ['area', 'area_id', text],
        ['area', 'name', text],
        ['floor', 'floor_id', text],
        ['floor', 'name', text],
        [
            'floor',
            'level',
            [
                'is',
                'is_not',
                'in',
                'not_in',
                'gt',
                'gte',
                'lt',
                'lte',
                'is_null',
                'is_not_null',
            ],
        ],
        ['label', 'label_id', text],
        ['label', 'name', text],
        ['label', 'description', nullable],
    ])('offers a %s %s what can match it', async (type, property, offered) => {
        const { el } = await getEntities(
            registry(type, { property, operator: 'is' }),
        );

        expect(optionValues(el, 'Operator')).toEqual(offered);
    });

    it('keeps a stored operator a list is not offered, and stays valid', async () => {
        const { el, emitted } = await getEntities(aliases({ operator: 'is' }));
        const { isValidConditions, getEntitiesConditionTypes } =
            await import('../../utils/condition-types.js');

        expect(control<HTMLSelectElement>(el, 'Operator').value).toBe('is');
        expect(optionLabels(el, 'Operator')[0]).toBe('is');
        expect(optionValues(el, 'Operator')).toContain('is');
        expect(emitted).toEqual([]);
        expect(
            isValidConditions(
                tree(aliases({ operator: 'is' })),
                getEntitiesConditionTypes(),
            ),
        ).toBe(true);
    });

    it.each([
        ['is', 'in'],
        ['contains', 'in'],
        ['starts_with', 'in'],
        ['is_not', 'not_in'],
        ['does_not_contain', 'not_in'],
        ['is_null', 'in'],
        ['is_not_null', 'not_in'],
    ])(
        'changes %s to %s when the property becomes a list',
        async (operator, expected) => {
            const { el, emitted } = await getEntities(
                registry('area', { operator }),
            );

            await pick(el, 'Property', 'aliases');

            expect(emitted.at(-1)!.conditions[0]).toMatchObject({
                property: 'aliases',
                operator: expected,
            });
        },
    );

    it.each([
        ['contains', 'is'],
        ['starts_with', 'is'],
        ['does_not_contain', 'is_not'],
    ])(
        'changes %s to %s when the property becomes a level',
        async (operator, expected) => {
            const { el, emitted } = await getEntities(
                registry('floor', { property: 'name', operator }),
            );

            await pick(el, 'Property', 'level');

            expect(emitted.at(-1)!.conditions[0]).toMatchObject({
                property: 'level',
                operator: expected,
            });
        },
    );

    it.each([
        ['name', 'gt', 'is'],
        ['aliases', 'lte', 'in'],
    ])(
        'changes a level to %s with %s to %s',
        async (property, operator, expected) => {
            const { el, emitted } = await getEntities(
                registry('floor', { property: 'level', operator }),
            );

            await pick(el, 'Property', property);

            expect(emitted.at(-1)!.conditions[0]).toMatchObject({
                property,
                operator: expected,
            });
        },
    );

    it('gives a condition with no operator none on a property change', async () => {
        const { el, emitted } = await getEntities(
            registry('area', { operator: undefined }),
        );

        await pick(el, 'Property', 'aliases');

        expect(emitted.at(-1)!.conditions[0]).toMatchObject({
            property: 'aliases',
        });
        expect(
            (emitted.at(-1)!.conditions[0] as BaseCondition).operator,
        ).toBeUndefined();
    });

    it('keeps one value for in, and none for is null', async () => {
        const { el, emitted } = await getEntities(
            registry('label', { property: 'description' }),
        );
        const operator = 'Operator';

        await pick(el, operator, 'not_in');
        expect(valueInputs(el)).toHaveLength(1);

        await pick(el, operator, 'is_null');
        expect(valueInputs(el)).toHaveLength(0);
        expect(emitted.at(-1)!.conditions[0]).toMatchObject({ values: [] });
    });

    it('offers the entity being tested casts and in group', async () => {
        const { el, emitted } = await getEntities();

        await add(el, 'trigger_entity');

        expect(emitted.at(-1)!.conditions).toStrictEqual([
            {
                condition: 'trigger_entity',
                state: 'new',
                property: 'state',
                operator: 'is',
                values: [str('')],
            },
        ]);
        expect(optionValues(el, 'Operator')).toContain('in_group');

        await pick(el, 'Operator', 'in_group');
        expect(all(el, '.value-row ha-ws-entity-selector')).toHaveLength(1);

        await act(el, 1, 'addCast');
        await pick(el, 'Cast', 'number');
        expect(emitted.at(-1)!.conditions[0]).toMatchObject({
            operator: 'in_group',
            cast: 'number',
        });
    });

    it('picks the group, or takes it from another source', async () => {
        const { el, emitted } = await getEntities({
            condition: 'trigger_entity',
            state: 'new',
            property: 'entity_id',
            operator: 'is',
            values: [{ value: '4', valueType: 'num' }],
        });
        const saved = () =>
            (emitted.at(-1)!.conditions[0] as BaseCondition).values;
        const inRow = (selector: string) =>
            all(el, `.value-row ${selector}`)[0];

        // a number can't name a group
        await pick(el, 'Operator', 'in_group');
        expect(saved()).toStrictEqual([str('')]);

        const picker = inRow('ha-ws-entity-selector');
        expect(picker.getAttribute('required-attribute')).toBe('entity_id');
        await report(el, picker, { value: 'group.lights' });
        expect(saved()).toStrictEqual([str('group.lights')]);

        const source = inRow('.source') as Element & {
            items: { value: string }[];
        };
        expect(source.items.map((item) => item.value)).toEqual([
            'value',
            'jsonata',
            'msg',
            'flow',
            'global',
            'entity',
        ]);
        await report(el, source, { value: 'msg' });
        expect(saved()).toStrictEqual([{ value: '', valueType: 'msg' }]);

        const [input] = valueInputs(el);
        await report(el, input, { type: 'msg', value: 'group' });
        expect(saved()).toStrictEqual([{ value: 'group', valueType: 'msg' }]);

        await report(el, input, { type: 'str', value: '' });
        expect(saved()).toStrictEqual([str('')]);
        expect(all(el, '.value-row ha-ws-entity-selector')).toHaveLength(1);
    });

    it('keeps the picker through what changes nothing', async () => {
        const inGroup = {
            condition: 'trigger_entity',
            state: 'new',
            property: 'entity_id',
            operator: 'in_group',
            values: [str('group.lights')],
        };
        const { el, emitted } = await getEntities(inGroup, {
            ...inGroup,
            values: [{ value: 'groups[0]', valueType: 'jsonata' }],
        });
        const [picker] = all(el, '.value-row ha-ws-entity-selector');
        const [source] = all(el, '.value-row .source');

        await report(el, picker, { value: 'group.lights' });
        await report(el, source, { value: 'value' });

        expect(emitted).toEqual([]);
        // an expression has a line to itself
        expect(all(el, '.values-container.full')).toHaveLength(1);
    });

    it('names a value type it has no source label for', async () => {
        const { getEntitiesConditionTypes } =
            await import('../../utils/condition-types.js');
        const types = getEntitiesConditionTypes();
        const tested = types[0] as ConditionType;
        for (const field of tested.fields) {
            if (field.type === 'comparison') delete field.valueTypes;
        }
        const { el } = await mount(
            tree(
                {
                    condition: 'trigger_entity',
                    operator: 'in_group',
                    values: [str('group.lights')],
                },
                { condition: 'trigger_entity', values: [str('left over')] },
            ),
            { conditionTypes: types, valueTypes: ['str', 'prevEntity'] },
        );
        const [source] = all<Element & { items: unknown[] }>(
            el,
            '.value-row .source',
        );

        expect(source.items.at(-1)).toEqual({
            value: 'prevEntity',
            label: 'prevEntity',
        });
        // with no operator there is nothing to pick a group for
        expect(valueInputs(el)).toHaveLength(1);
    });

    it('keeps disabled conditions and groups through duplicate, copy and paste', async () => {
        const device = registry('device', { enabled: false });
        const group = {
            condition: 'or' as const,
            enabled: false,
            conditions: [registry('label')],
        };
        const { el, emitted } = await getEntities(device, group);

        await act(el, 1, 'duplicate');
        expect(emitted.at(-1)!.conditions).toStrictEqual([
            device,
            device,
            group,
        ]);

        await act(el, 3, 'copy');
        await act(el, 0, 'paste');
        expect(emitted.at(-1)!.conditions.at(-1)).toStrictEqual(group);
    });

    const pasteDisabled = async (el: HaConditionsEditor) => {
        all<HTMLButtonElement>(el, '.menu-button')[0].click();
        await el.updateComplete;
        const paste = menu(el).items.find((item) => item.value === 'paste') as {
            disabledReason?: string;
        };
        return !!paste.disabledReason;
    };

    it.each([
        ['a registry condition', registry('floor')],
        [
            'in group',
            {
                condition: 'trigger_entity',
                state: 'new',
                property: 'entity_id',
                operator: 'in_group',
                values: [str('group.lights')],
            },
        ],
    ])('does not paste %s into another node', async (_, leaf) => {
        const source = await getEntities(leaf);
        await act(source.el, 1, 'copy');
        const other = await mount(tree(context('a')), {
            conditionTypes: [trigger, 'entity', 'context', 'jsonata'],
        });

        expect(await pasteDisabled(other.el)).toBe(true);
    });
});
