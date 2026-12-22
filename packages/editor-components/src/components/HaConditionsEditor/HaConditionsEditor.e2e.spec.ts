import './HaConditionsEditor.js';

import { afterEach, describe, expect, it } from 'vitest';
import { commands, userEvent } from 'vitest/browser';

import type {
    ConditionNode,
    LogicalCondition,
} from '../../utils/condition-utils.js';
import type { NRMenu } from '../NRMenu/NRMenu.js';
import type { HaConditionsEditor } from './HaConditionsEditor.js';

declare module 'vitest/browser' {
    interface BrowserCommands {
        dragSlowly: (from: string, to: string) => Promise<void>;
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

    it('moves a condition into a nested group', async () => {
        const { el, changes } = await mountWatched([
            context('a'),
            { condition: 'or', conditions: [context('b')] },
        ]);

        await commands.dragSlowly(handle(0), row(1));

        await expect
            .poll(() => (el.getConditions() as LogicalCondition).conditions)
            .toHaveLength(1);
        const [group] = (el.getConditions() as LogicalCondition)
            .conditions as LogicalCondition[];
        expect(group.condition).toBe('or');
        expect(
            group.conditions.map((c) => (c as { property: string }).property),
        ).toEqual(expect.arrayContaining(['a', 'b']));
        expect(changes).toHaveLength(1);
        expect(all(el, '.condition-row')).toHaveLength(2);
    });

    it('moves a condition into an empty group', async () => {
        const { el } = await mountWatched([
            { condition: 'or', conditions: [] },
            context('a'),
        ]);

        await commands.dragSlowly(handle(0), `${editor} .empty-state`);

        await expect
            .poll(() => el.getConditions())
            .toEqual({
                condition: 'and',
                conditions: [{ condition: 'or', conditions: [context('a')] }],
            });
        expect(all(el, '.condition-row')).toHaveLength(1);
    });
});
