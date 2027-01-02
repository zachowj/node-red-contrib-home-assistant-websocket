import './HaConditionsEditor.js';

import Sortable from 'sortablejs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { commands, userEvent } from 'vitest/browser';

import { setHaDataSource } from '../../data/ha-data-source.js';
import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import {
    type ConditionType,
    GET_ENTITIES_VALUE_TYPES,
    getEntitiesConditionTypes,
} from '../../utils/condition-types.js';
import type {
    BaseCondition,
    ConditionNode,
    LogicalCondition,
} from '../../utils/condition-utils.js';
import type { NRMenu } from '../NRMenu/NRMenu.js';
import type { HaConditionsEditor } from './HaConditionsEditor.js';

declare module 'vitest/browser' {
    interface BrowserCommands {
        dragSlowly: (
            from: string,
            to: string,
            options?: { steps?: number },
        ) => Promise<void>;
    }
}

const context = (property: string): ConditionNode => ({
    condition: 'context',
    property,
    propertyType: 'flow',
    operator: 'is',
    values: [{ value: 'x', valueType: 'str' }],
});

async function mount(
    conditions: ConditionNode[] = [],
): Promise<HaConditionsEditor> {
    const el = document.createElement('ha-ws-conditions-editor');
    el.conditionTypes = ['entity', 'context'];
    el.setConditions({ condition: 'and', conditions });
    document.body.append(el);
    await el.updateComplete;
    return el;
}

const all = <T extends Element>(el: HaConditionsEditor, selector: string) => [
    ...el.shadowRoot!.querySelectorAll<T>(selector),
];

const menu = (el: HaConditionsEditor) =>
    all<NRMenu>(el, 'ha-ws-menu')[0] as NRMenu;

// The root group's button comes first, then one per condition
const moreButtons = (el: HaConditionsEditor) =>
    all<HTMLButtonElement>(el, '.menu-button');

const addButton = (el: HaConditionsEditor) =>
    all<HTMLButtonElement>(el, '[data-picker-anchor]')[0];

const itemLabels = (el: HaConditionsEditor) =>
    [...menu(el).shadowRoot!.querySelectorAll('[role="menuitem"]')].map((i) =>
        i.textContent!.trim(),
    );

async function settle(el: HaConditionsEditor): Promise<void> {
    await el.updateComplete;
    await menu(el).updateComplete;
    await el.updateComplete;
}

async function press(el: HaConditionsEditor, keys: string): Promise<void> {
    await userEvent.keyboard(keys);
    await settle(el);
}

async function openMore(el: HaConditionsEditor, index: number): Promise<void> {
    moreButtons(el)[index].focus();
    await press(el, '{Enter}');
}

const focused = (el: HaConditionsEditor) => el.shadowRoot!.activeElement;

const focusedItem = (el: HaConditionsEditor) =>
    menu(el).shadowRoot!.activeElement?.textContent?.trim();

const properties = (el: HaConditionsEditor) =>
    (
        el.getConditions() as { conditions: { property: string }[] }
    ).conditions.map((c) => c.property);

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

describe('ha-ws-conditions-editor menus', () => {
    it('names the ⋮ buttons "More options" and marks them as menu triggers', async () => {
        const el = await mount([context('a')]);

        for (const button of moreButtons(el)) {
            expect(button.getAttribute('aria-label')).toBe('More options');
            expect(button.getAttribute('aria-haspopup')).toBe('menu');
            expect(button.getAttribute('aria-expanded')).toBe('false');
        }
    });

    it('offers the actions that apply to a condition and to the root group', async () => {
        const el = await mount([context('a')]);

        await openMore(el, 1);
        expect(itemLabels(el)).toEqual(['Duplicate', 'Copy', 'Cut', 'Delete']);
        await press(el, '{Escape}');

        // Paste appears once something is on the clipboard
        await openMore(el, 1);
        await press(el, '{ArrowDown}{Enter}');
        await openMore(el, 0);
        expect(itemLabels(el)).toEqual(['Copy', 'Paste', 'Delete all']);
    });

    it('expands only the trigger of the open menu, and returns focus on Escape', async () => {
        const el = await mount([context('a')]);
        const [root, row] = moreButtons(el);

        await openMore(el, 1);
        expect(focusedItem(el)).toBe('Duplicate');
        expect(row.getAttribute('aria-expanded')).toBe('true');
        expect(row.getAttribute('aria-controls')).toBe(menu(el).id);
        expect(root.getAttribute('aria-expanded')).toBe('false');

        await press(el, '{Escape}');
        expect(menu(el).open).toBe(false);
        expect(row.getAttribute('aria-expanded')).toBe('false');
        expect(focused(el)).toBe(row);
    });

    it('closes when its trigger is clicked again', async () => {
        const el = await mount([context('a')]);
        const row = moreButtons(el)[1];

        await userEvent.click(row);
        await settle(el);
        await userEvent.click(row);
        await settle(el);

        expect(menu(el).open).toBe(false);
        expect(focused(el)).toBe(row);
    });

    it('opens from the arrow keys, ArrowUp on the last item', async () => {
        const el = await mount([context('a')]);

        moreButtons(el)[1].focus();
        await press(el, '{ArrowUp}');
        expect(focusedItem(el)).toBe('Delete');
        await press(el, '{Escape}');
        await press(el, '{ArrowDown}');
        expect(focusedItem(el)).toBe('Duplicate');
    });

    it('duplicates and keeps focus on the trigger', async () => {
        const el = await mount([context('a')]);
        const row = moreButtons(el)[1];

        await openMore(el, 1);
        await press(el, '{Enter}');

        expect(properties(el)).toEqual(['a', 'a']);
        expect(focused(el)).toBe(row);
    });

    it.each(['Cut', 'Delete'])(
        "after %s, focuses the parent group's ⋮ button",
        async (action) => {
            const el = await mount([context('a'), context('b')]);

            await openMore(el, 1);
            await press(
                el,
                action === 'Cut'
                    ? '{ArrowDown}{ArrowDown}{Enter}'
                    : '{End}{Enter}',
            );

            expect(properties(el)).toEqual(['b']);
            expect(focused(el)).toBe(moreButtons(el)[0]);
        },
    );

    it('clears the tree with Delete all and focuses Add Condition', async () => {
        const el = await mount();
        el.setConditions({
            condition: 'or',
            conditions: [context('a'), context('b')],
        });
        await el.updateComplete;

        await openMore(el, 0);
        await press(el, '{End}{Enter}');

        expect(el.getConditions()).toEqual({
            condition: 'and',
            conditions: [],
        });
        expect(focused(el)).toBe(addButton(el));
    });

    it('adds a condition of the type picked from the Add Condition menu', async () => {
        const el = await mount();
        const add = addButton(el);
        expect(add.getAttribute('aria-haspopup')).toBe('menu');
        expect(add.getAttribute('aria-expanded')).toBe('false');

        add.focus();
        await press(el, '{Enter}');
        expect(add.getAttribute('aria-expanded')).toBe('true');
        expect(menu(el).getAttribute('aria-label')).toBe('+ Add Condition');
        expect(itemLabels(el)).toEqual(['Entity State', 'Context']);

        await press(el, '{ArrowDown}{Enter}');
        expect(el.getConditions()).toMatchObject({
            conditions: [{ condition: 'context' }],
        });
        expect(focused(el)).toBe(add);
    });
});

describe('ha-ws-conditions-editor drag', () => {
    const editor = 'ha-ws-conditions-editor';
    const handle = (n: number) =>
        `${editor} .condition-row .drag-handle >> nth=${n}`;
    const row = (n: number) => `${editor} .condition-row >> nth=${n}`;

    const entity = (id: string): ConditionNode => ({
        condition: 'entity',
        entity: id,
        property: 'state',
        operator: 'is',
        values: [{ value: 'on', valueType: 'str' }],
    });

    const entityOf = (row: Element) =>
        (
            row.querySelector('ha-ws-entity-selector') as
                (HTMLElement & { value?: string }) | null
        )?.value;

    const rowEntities = (el: HaConditionsEditor) =>
        all(el, '.condition-row').map(entityOf);

    const leafEntities = (node: ConditionNode): string[] =>
        'conditions' in node
            ? node.conditions.flatMap(leafEntities)
            : [(node as BaseCondition).entity ?? ''];

    const castEntities = (el: HaConditionsEditor) =>
        all(el, '.condition-row')
            .filter((r) => r.querySelector('.condition-field.cast'))
            .map(entityOf)
            .sort();

    const highlightedEntities = (el: HaConditionsEditor) =>
        all(el, '.condition-row.recently-inserted').map(entityOf);

    async function addUnpickedCast(el: HaConditionsEditor, index: number) {
        const button = all(el, '.condition-row')[
            index
        ].querySelector<HTMLButtonElement>('.menu-button')!;
        button.focus();
        await press(el, '{Enter}');
        expect(focusedItem(el)).toBe('Add cast');
        await press(el, '{Enter}');
        await settle(el);
    }

    async function mountWatched(conditions: ConditionNode[]) {
        const el = await mount(conditions);
        const changes: unknown[] = [];
        el.addEventListener('conditions-changed', (e) =>
            changes.push((e as CustomEvent).detail.conditions),
        );
        // Sortable is set up on the next frame
        await new Promise(requestAnimationFrame);
        return { el, changes };
    }

    it('moves a condition within its group by the handle', async () => {
        const { el, changes } = await mountWatched([
            context('a'),
            context('b'),
            context('c'),
        ]);

        await commands.dragSlowly(handle(0), row(2));

        await expect.poll(() => properties(el)).toEqual(['b', 'c', 'a']);
        expect(changes).toHaveLength(1);
        expect(all(el, '.condition-row')).toHaveLength(3);
        expect(all(el, '.sortable-drag-over')).toHaveLength(0);
    });

    it('drags get entities conditions with what they hold', async () => {
        const area: ConditionNode = {
            condition: 'area',
            property: 'aliases',
            operator: 'contains',
            values: [{ value: 'den', valueType: 'str' }],
            enabled: false,
        };
        const tested: ConditionNode = {
            condition: 'trigger_entity',
            state: 'new',
            property: 'entity_id',
            operator: 'in_group',
            values: [{ value: 'group.lights', valueType: 'str' }],
        };
        const { el, changes } = await mountWatched([]);
        el.conditionTypes = getEntitiesConditionTypes();
        el.valueTypes = GET_ENTITIES_VALUE_TYPES;
        el.setConditions({ condition: 'and', conditions: [area, tested] });
        await settle(el);
        await new Promise(requestAnimationFrame);

        await commands.dragSlowly(handle(0), row(1));

        await expect
            .poll(() => el.getConditions())
            .toStrictEqual({ condition: 'and', conditions: [tested, area] });
        expect(changes).toHaveLength(1);
    });

    it('moves a condition out of a nested group', async () => {
        const { el, changes } = await mountWatched([
            { condition: 'or', conditions: [context('b'), context('a')] },
            context('c'),
        ]);

        await commands.dragSlowly(handle(1), row(2), { steps: 10 });

        const root = () => (el.getConditions() as LogicalCondition).conditions;
        await expect.poll(() => root()).toHaveLength(3);
        const [group, ...rest] = root();
        expect(group).toEqual({ condition: 'or', conditions: [context('b')] });
        expect(rest).toEqual(
            expect.arrayContaining([context('a'), context('c')]),
        );
        expect(changes).toHaveLength(1);
        expect(all(el, '.condition-row')).toHaveLength(3);
    });

    it('keeps the highlight and unpicked cast after a reorder within a group', async () => {
        const { el, changes } = await mountWatched([
            entity('a'),
            entity('b'),
            entity('c'),
        ]);
        await addUnpickedCast(el, 0);
        expect(castEntities(el)).toEqual(['a']);

        await commands.dragSlowly(handle(0), row(2));
        await el.updateComplete;

        expect(rowEntities(el)).toEqual(['b', 'c', 'a']);
        expect(rowEntities(el)).toEqual(leafEntities(el.getConditions()));
        expect(highlightedEntities(el)).toEqual(['a']);
        expect(castEntities(el)).toEqual(['a']);
        expect(changes).toHaveLength(1);
        await expect
            .poll(() => all(el, '.condition-row.recently-inserted').length)
            .toBe(0);
    });

    it('keeps the highlight and unpicked casts after dropping into another group', async () => {
        const { el, changes } = await mountWatched([
            entity('a'),
            { condition: 'or', conditions: [entity('b')] },
            entity('c'),
        ]);
        await addUnpickedCast(el, 0);
        await addUnpickedCast(el, 1);

        await commands.dragSlowly(handle(0), row(1), { steps: 10 });
        await el.updateComplete;

        await expect
            .poll(
                () =>
                    (
                        (el.getConditions() as LogicalCondition)
                            .conditions[0] as LogicalCondition | undefined
                    )?.conditions?.length,
            )
            .toBe(2);
        const [group, rest] = (el.getConditions() as LogicalCondition)
            .conditions;
        expect((group as LogicalCondition).condition).toBe('or');
        expect(leafEntities(group).sort()).toEqual(['a', 'b']);
        expect((rest as BaseCondition).entity).toBe('c');
        expect(rowEntities(el)).toEqual(leafEntities(el.getConditions()));
        expect(rowEntities(el)).toHaveLength(3);
        expect(highlightedEntities(el)).toEqual(['a']);
        expect(castEntities(el)).toEqual(['a', 'b']);
        expect(changes).toHaveLength(1);
        await expect
            .poll(() => all(el, '.condition-row.recently-inserted').length)
            .toBe(0);
    });

    it('keeps the highlight and unpicked casts when a group is dragged', async () => {
        const { el, changes } = await mountWatched([
            { condition: 'or', conditions: [entity('b'), entity('c')] },
            entity('a'),
        ]);
        await addUnpickedCast(el, 0);
        await addUnpickedCast(el, 1);

        await commands.dragSlowly(
            `${editor} .logical-group.or > .logical-group-header .drag-handle`,
            row(2),
            { steps: 10 },
        );
        await el.updateComplete;

        await expect
            .poll(() => leafEntities(el.getConditions()))
            .toEqual(['a', 'b', 'c']);
        expect(rowEntities(el)).toEqual(['a', 'b', 'c']);
        expect(all(el, '.logical-group.or.recently-inserted')).toHaveLength(1);
        expect(highlightedEntities(el)).toEqual([]);
        expect(castEntities(el)).toEqual(['b', 'c']);
        expect(changes).toHaveLength(1);
        await expect
            .poll(() => all(el, '.logical-group.recently-inserted').length)
            .toBe(0);
    });

    const root = (el: HaConditionsEditor) =>
        (el.getConditions() as LogicalCondition).conditions;

    const list = (el: HaConditionsEditor, path: string) =>
        all<HTMLElement>(el, `[data-sortable-path="${path}"]`)[0];

    const groupHandle = (operator: string) =>
        `${editor} .logical-group.${operator} > .logical-group-header .drag-handle`;

    // Sortable's index counts the empty group's placeholder, so it can be past
    // the end of the group
    it('drops into an empty group without logging an error', async () => {
        const error = vi.spyOn(console, 'error');
        const { el } = await mountWatched([
            context('a'),
            { condition: 'or', conditions: [] },
        ]);
        Sortable.get(list(el, ''))!.options.onAdd!({
            from: list(el, ''),
            to: list(el, '1'),
            item: document.createElement('div'),
            oldIndex: 0,
            newIndex: 1,
        } as unknown as Sortable.SortableEvent);

        expect(root(el)).toEqual([
            { condition: 'or', conditions: [context('a')] },
        ]);
        expect(error).not.toHaveBeenCalled();
    });

    // a real drag misses an empty group in Firefox, so the handlers are called
    it('highlights an empty group while a condition is dragged over it', async () => {
        const { el } = await mountWatched([
            context('a'),
            { condition: 'or', conditions: [] },
        ]);
        const { onMove, onEnd } = Sortable.get(list(el, ''))!.options;
        const drag = { from: list(el, ''), to: list(el, '1') };

        onMove!(drag as unknown as Sortable.MoveEvent, new Event('dragover'));
        expect([...list(el, '1').classList]).toContain(
            'sortable-drag-over-empty',
        );

        onEnd!(drag as unknown as Sortable.SortableEvent);
        expect(all(el, '.sortable-drag-over-empty')).toHaveLength(0);
    });

    it('drops a condition into a "not" group that has one already', async () => {
        const { el, changes } = await mountWatched([
            context('a'),
            { condition: 'not', conditions: [context('b')] },
        ]);

        // the list, not its row: the row's position among the rows changes if
        // the groups swap on the way
        await commands.dragSlowly(
            handle(0),
            `${editor} [data-sortable-path="1"]`,
            { steps: 10 },
        );

        await expect.poll(() => root(el)).toHaveLength(1);
        expect((root(el)[0] as LogicalCondition).conditions).toEqual(
            expect.arrayContaining([context('a'), context('b')]),
        );
        expect(changes).toHaveLength(1);
    });

    it('does not move a group into itself', async () => {
        const conditions: ConditionNode[] = [
            {
                condition: 'or',
                conditions: [
                    context('a'),
                    { condition: 'not', conditions: [context('b')] },
                ],
            },
        ];
        const { el, changes } = await mountWatched(conditions);

        await commands.dragSlowly(groupHandle('or'), row(1), { steps: 10 });
        await el.updateComplete;

        expect(root(el)).toEqual(conditions);
        expect(changes).toHaveLength(0);
        expect(all(el, '.condition-row')).toHaveLength(2);
    });

    it('can still drag after being removed and appended again', async () => {
        const { el } = await mountWatched([context('a'), context('b')]);

        el.remove();
        document.body.append(el);
        await el.updateComplete;
        await new Promise(requestAnimationFrame);
        await commands.dragSlowly(handle(0), row(1));

        await expect.poll(() => properties(el)).toEqual(['b', 'a']);
    });

    it('destroys the Sortable of a deleted group', async () => {
        const { el } = await mountWatched([
            context('a'),
            { condition: 'or', conditions: [context('b')] },
        ]);
        const removed = list(el, '1');
        expect(Sortable.get(removed)).toBeTruthy();

        el.setConditions({ condition: 'and', conditions: [context('a')] });
        await el.updateComplete;

        expect(removed.isConnected).toBe(false);
        expect(Sortable.get(removed)).toBeFalsy();
    });

    // Sortable reports a drop from the DOM, which a tree set mid-drag has left
    // behind, so the handlers are called with such a report
    it.each(['onAdd', 'onEnd'] as const)(
        '%s ignores a row that is no longer in the tree',
        async (handler) => {
            const error = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            const { el, changes } = await mountWatched([context('a')]);
            const from = list(el, '');

            Sortable.get(from)!.options[handler]!({
                from,
                to: from,
                item: document.createElement('div'),
                oldIndex: 5,
                newIndex: 0,
            } as unknown as Sortable.SortableEvent);

            expect(error).toHaveBeenCalledWith(
                'onDrop: cannot move the condition at',
                [5],
            );
            expect(root(el)).toEqual([context('a')]);
            expect(changes).toHaveLength(0);
        },
    );
});

const nodeEntityType: ConditionType = {
    value: 'trigger_entity',
    label: 'Node entity',
    fields: [
        { type: 'property', label: 'Property', default: 'state' },
        { type: 'comparison' },
    ],
};

const EVERY_PATH = ['state', 'attributes.brightness', 'attributes.code'];

/** A leaf with a property field, its text empty so the list is whole. */
const propertyLeaf = (condition: string, entity?: string): ConditionNode => ({
    condition,
    ...(entity === undefined ? {} : { entity }),
    property: '',
    operator: 'is',
    values: [{ value: 'on', valueType: 'str' }],
});

/** What the property field of the leaf at `index` suggests. */
async function suggestions(el: HaConditionsEditor, index = 0) {
    const field = all(el, 'ha-ws-property-combobox')[index];
    const combobox = field.shadowRoot!.querySelector('ha-ws-combobox')!;
    await combobox.updateComplete;
    const input = combobox.shadowRoot!.querySelector('input')!;
    input.focus();
    await userEvent.keyboard('{ArrowDown}');
    const options = () =>
        [...combobox.shadowRoot!.querySelectorAll('[role="option"]')].map(
            (option) => option.textContent!.trim(),
        );
    await expect.poll(() => options().length).toBeGreaterThan(0);
    return options;
}

async function mountWithEntities(
    conditions: ConditionNode[],
    nodeEntityId = '',
): Promise<HaConditionsEditor> {
    const fake = installFakeHaDataSource();
    fake.setProperties('s1', EVERY_PATH);
    fake.setProperties('s1', ['state', 'attributes.brightness'], 'light.a');
    fake.setProperties('s1', ['state', 'attributes.code'], 'lock.b');
    const el = document.createElement('ha-ws-conditions-editor');
    el.serverId = 's1';
    el.nodeEntityId = nodeEntityId;
    el.conditionTypes = [nodeEntityType, 'entity'];
    el.setConditions({ condition: 'and', conditions });
    document.body.append(el);
    await el.updateComplete;
    return el;
}

describe('ha-ws-conditions-editor property suggestions', () => {
    afterEach(() => setHaDataSource(undefined));

    it("suggests the properties of the node's entity only", async () => {
        const el = await mountWithEntities(
            [propertyLeaf('trigger_entity')],
            'light.a',
        );

        const options = await suggestions(el);

        expect(options()).toEqual(['state', 'attributes.brightness']);
    });

    it('follows the node entity while the list is open', async () => {
        const el = await mountWithEntities(
            [propertyLeaf('trigger_entity')],
            'light.a',
        );
        const options = await suggestions(el);

        el.nodeEntityId = 'lock.b';

        await expect.poll(options).toEqual(['state', 'attributes.code']);
    });

    it.each([
        ['no entity', ''],
        ['an unknown entity', 'light.gone'],
        ['a mustache template', '{{topic}}'],
    ])('suggests the properties of every entity with %s', async (_, id) => {
        const el = await mountWithEntities(
            [propertyLeaf('trigger_entity')],
            id,
        );

        const options = await suggestions(el);

        expect(options()).toEqual(EVERY_PATH);
    });

    it.each([
        ['its own entity', 'lock.b', ['state', 'attributes.code']],
        ['no entity yet', '', EVERY_PATH],
        ['no entity stored', undefined, EVERY_PATH],
    ])(
        'leaves an Entity condition with %s to itself',
        async (_, entity, expected) => {
            const el = await mountWithEntities(
                [propertyLeaf('entity', entity)],
                'light.a',
            );

            const options = await suggestions(el);

            expect(options()).toEqual(expected);
        },
    );
});

const newOld = {
    type: 'select' as const,
    key: 'state' as const,
    label: 'State',
    options: ['new', 'old'].map((value) => ({ value, label: value })),
};

/** As events: state declares it, with a choice of state. */
const triggeringEntityType: ConditionType = {
    ...nodeEntityType,
    label: 'Triggering entity',
    fields: [newOld, ...nodeEntityType.fields],
};

const leaf = (
    extra: Partial<BaseCondition> = {},
    condition = 'trigger_entity',
): ConditionNode => ({
    condition,
    property: 'state',
    operator: 'is',
    values: [{ value: 'on', valueType: 'str' }],
    ...extra,
});

async function mountNode(
    type: ConditionType,
    conditions: ConditionNode[] = [],
): Promise<HaConditionsEditor> {
    const el = document.createElement('ha-ws-conditions-editor');
    el.conditionTypes = [type, 'context'];
    el.valueTypes = ['str', 'flow'];
    el.setConditions({ condition: 'and', conditions });
    document.body.append(el);
    await el.updateComplete;
    return el;
}

/** Copies the first condition of an editor that offers all it has. */
async function copyFrom(condition: ConditionNode): Promise<void> {
    const el = await mountNode(triggeringEntityType, [condition]);
    await openMore(el, 1);
    await press(el, '{ArrowDown}{Enter}');
    el.remove();
}

const pasteItem = (el: HaConditionsEditor) =>
    [
        ...menu(el).shadowRoot!.querySelectorAll<HTMLButtonElement>(
            '[role="menuitem"]',
        ),
    ].find((i) => i.textContent!.trim().startsWith('Paste'))!;

const REASON = 'Not supported by this node';

/** What the Paste item tells a screen reader besides its name. */
const description = (item: HTMLElement) =>
    (item.getRootNode() as ShadowRoot).getElementById(
        item.getAttribute('aria-describedby') ?? '',
    )?.textContent;

describe('ha-ws-conditions-editor paste', () => {
    const group = (...conditions: ConditionNode[]): ConditionNode => ({
        condition: 'or',
        conditions,
    });

    it.each([
        ['a condition type', leaf({}, 'sun')],
        ['a state choice', leaf({ state: 'old' })],
        ['a Context source', leaf({ propertyType: 'msg' }, 'context')],
        ['a value type', leaf({ values: [{ value: 'a', valueType: 'msg' }] })],
        [
            'a nested, disabled condition',
            group(leaf(), group(leaf({ state: 'old', enabled: false }))),
        ],
    ])('is disabled for %s the node does not offer', async (_, condition) => {
        await copyFrom(condition);
        const el = await mountNode(nodeEntityType);

        await openMore(el, 0);
        const paste = pasteItem(el);

        expect(paste.getAttribute('aria-disabled')).toBe('true');
        expect(paste.textContent).toContain(REASON);
        expect(paste.getAttribute('aria-label')).toBe('Paste');
        expect(description(paste)).toBe(REASON);

        await userEvent.click(paste, { force: true });
        await settle(el);

        expect(el.getConditions()).toEqual({
            condition: 'and',
            conditions: [],
        });
    });

    it('is disabled on a condition and a group too', async () => {
        await copyFrom(leaf({ state: 'old' }));
        const el = await mountNode(nodeEntityType, [group(leaf())]);

        for (const index of [1, 2]) {
            await openMore(el, index);
            expect(pasteItem(el).getAttribute('aria-disabled')).toBe('true');
            await press(el, '{Escape}');
        }
    });

    it('pastes a Node entity condition into a node with no state choice', async () => {
        await copyFrom(group(leaf({ state: 'new' })));
        const el = await mountNode(nodeEntityType);

        await openMore(el, 0);
        const paste = pasteItem(el);
        expect(paste.hasAttribute('aria-disabled')).toBe(false);
        expect(paste.textContent!.trim()).toBe('Paste');
        await userEvent.click(paste);
        await settle(el);

        expect(el.getConditions()).toMatchObject({
            conditions: [{ conditions: [{ condition: 'trigger_entity' }] }],
        });
    });

    it('reads value types that are declared as objects', async () => {
        await copyFrom(leaf());
        const el = await mountNode(nodeEntityType);
        el.valueTypes = [{ value: 'str', label: 'string' }];
        await el.updateComplete;

        await openMore(el, 0);

        expect(pasteItem(el).hasAttribute('aria-disabled')).toBe(false);
    });

    it('gives a pasted Node entity condition the state choice of the node', async () => {
        await copyFrom(group(leaf()));
        const el = await mountNode(triggeringEntityType);

        await openMore(el, 0);
        await userEvent.click(pasteItem(el));
        await settle(el);

        expect(el.getConditions()).toMatchObject({
            conditions: [{ conditions: [{ state: 'new' }] }],
        });
    });
});
