import './HaSidebarPanel.js';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
    accordionDetails as details,
    accordionSummary as summary,
} from '../../test-helpers/accordion.js';
import {
    ENTITIES,
    ISSUES,
    LABELS,
    NOTICE,
} from '../../test-helpers/sidebar-samples.js';
import type { HaConfigList } from './HaConfigList.js';
import type { HaIssueList } from './HaIssueList.js';

afterEach(() => {
    document.body.innerHTML = '';
});

const all = <T extends Element = HTMLElement>(
    el: Element,
    selector: string,
) => [...el.shadowRoot!.querySelectorAll<T>(selector)];
const texts = (el: Element, selector: string) =>
    all(el, selector).map((found) => found.textContent!.trim());

describe('ha-ws-config-list', () => {
    async function mount(items = ENTITIES) {
        const el = document.createElement('ha-ws-config-list') as HaConfigList;
        el.items = items;
        el.filterLabel = 'Type';
        el.searchLabel = 'Find uses';
        document.body.append(el);
        await el.updateComplete;
        const select = () => all<HTMLSelectElement>(el, 'select')[0];
        const update = async (next: typeof items) => {
            el.items = next;
            await el.updateComplete;
        };
        return { el, select, update };
    }

    it('lists the configs in the order given, as text', async () => {
        const { el } = await mount([
            { id: 'b', name: '<b>B</b>', count: 3 },
            { id: 'a', name: 'A', count: 0 },
        ]);
        expect(texts(el, '.name')).toEqual(['<b>B</b>', 'A']);
        expect(texts(el, '.count')).toEqual(['3', '0']);
        expect(all(el, 'b, select')).toEqual([]);
    });

    it('names its buttons', async () => {
        const { el } = await mount();
        const [name, count] = all(el, 'button');
        expect([name.title, name.ariaLabel]).toEqual([
            'Front door',
            'Front door',
        ]);
        expect([count.title, count.ariaLabel]).toEqual([
            'Find uses',
            'Find uses (2): Front door',
        ]);
    });

    it('tells which config was pressed', async () => {
        const { el } = await mount();
        const heard = vi.fn();
        for (const type of ['config-edit', 'config-search']) {
            document.body.addEventListener(
                type,
                (e) => heard(type, (e as CustomEvent).detail),
                { once: true },
            );
        }
        await userEvent.click(all(el, '.name')[1]);
        await userEvent.click(all(el, '.count')[2]);
        expect(heard.mock.calls).toEqual([
            ['config-edit', { id: 'lamp' }],
            ['config-search', { id: 'pump' }],
        ]);
    });

    it('filters by type, starting with all', async () => {
        const { el, select } = await mount();
        expect([...select().options].map((o) => o.value)).toEqual([
            '',
            'binary_sensor',
            'switch',
        ]);
        expect(select().value).toBe('');
        await userEvent.selectOptions(select(), 'binary_sensor');
        expect(texts(el, '.name')).toEqual(['Front door']);
        await userEvent.selectOptions(select(), '');
        expect(texts(el, '.name')).toHaveLength(3);
    });

    it('keeps the filter when the configs change', async () => {
        const { el, select, update } = await mount();
        await userEvent.selectOptions(select(), 'switch');
        await update([
            ...ENTITIES,
            { id: 'bell', name: 'Bell', count: 0, type: 'button' },
            { id: 'fan', name: 'Fan', count: 0, type: 'switch' },
        ]);
        expect(select().value).toBe('switch');
        expect(texts(el, '.name')).toEqual(['Porch lamp', 'Pump', 'Fan']);
    });

    it('keeps the filter, and a way back, when its type is the only one left', async () => {
        const untyped = { id: 'x', name: 'No type', count: 0 };
        const { el, select, update } = await mount([...ENTITIES, untyped]);
        await userEvent.selectOptions(select(), 'switch');
        await update([ENTITIES[1], untyped]);
        expect(select().value).toBe('switch');
        expect(texts(el, '.name')).toEqual(['Porch lamp']);

        await update([...ENTITIES, untyped]);
        expect(select().value).toBe('switch');
        expect(texts(el, '.name')).toEqual(['Porch lamp', 'Pump']);

        await update([ENTITIES[1], untyped]);
        await userEvent.selectOptions(select(), '');
        expect(texts(el, '.name')).toEqual(['Porch lamp', 'No type']);
        // One type is nothing to filter by
        expect(select()).toBeUndefined();
    });

    it('shows all again when its type is gone', async () => {
        const { el, select, update } = await mount([
            ...ENTITIES,
            { id: 'bell', name: 'Bell', count: 0, type: 'button' },
        ]);
        await userEvent.selectOptions(select(), 'button');
        await update(ENTITIES);
        expect(select().value).toBe('');
        expect(texts(el, '.name')).toHaveLength(3);
    });
});

describe('ha-ws-issue-list', () => {
    /** Mounts the list, by default with the hidden issues shown */
    async function mount(items = ISSUES, showHidden = true) {
        const el = document.createElement('ha-ws-issue-list') as HaIssueList;
        el.items = items;
        el.labels = LABELS.issueList;
        document.body.append(el);
        await el.updateComplete;
        const checkbox = all<HTMLInputElement>(el, 'input')[0];
        if (showHidden && checkbox) await userEvent.click(checkbox);
        return { el, checkbox };
    }

    it('lists the nodes with their issues, as text', async () => {
        const { el } = await mount([
            {
                ...ISSUES[0],
                name: '<b>x</b>',
                issues: [
                    { type: 'tagId', message: '<i>y</i>', hidden: false },
                    { type: 'tagId', message: 'z', hidden: false },
                ],
            },
        ]);
        expect(texts(el, '.name')).toEqual(['<b>x</b>']);
        expect(texts(el, '.messages > li')).toEqual(['<i>y</i>', 'z']);
    });

    it('lists the nodes under their flow, a flow at a time', async () => {
        const [action, tag] = ISSUES;
        const lights = { id: 'f1', name: '<b>Lights</b>' };
        const { el } = await mount([
            { ...NOTICE, flow: undefined },
            { ...action, flow: lights },
            // Another flow of the same name
            { ...tag, flow: { id: 'f2', name: '<b>Lights</b>' } },
            { ...NOTICE, id: 'other', name: 'Other', flow: lights },
        ]);
        expect(all(el, 'h3, .name').map((e) => e.textContent!.trim())).toEqual([
            'All events',
            '<b>Lights</b>',
            'Turn on the lamp',
            'Other',
            '<b>Lights</b>',
            'Front door tag',
        ]);
    });

    it("lists a node's messages of the same type together", async () => {
        const issue = (type: string, message: string) => ({
            type,
            message,
            hidden: false,
        });
        const { el } = await mount([
            {
                ...ISSUES[0],
                issues: [
                    issue('entityId', 'a'),
                    issue('areaId', 'b'),
                    issue('entityId', 'c'),
                ],
            },
        ]);
        expect(texts(el, '.messages > li')).toEqual(['a', 'c', 'b']);
    });

    it('has a button per type, named after its first message', async () => {
        const [entity, area] = ISSUES[0].issues;
        const { el } = await mount([
            {
                ...ISSUES[0],
                issues: [
                    entity,
                    area,
                    { ...entity, message: 'Entity light.lost not found' },
                ],
            },
        ]);
        expect(all(el, 'button').map((b) => b.ariaLabel)).toEqual([
            'Find in Workspace: Turn on the lamp',
            'Open Editor: Turn on the lamp',
            'Hide: Turn on the lamp, Entity light.gone not found',
            'Hide: Turn on the lamp, Target area attic not found',
        ]);
        expect(all(el, '.row button')).toHaveLength(2);
    });

    it('greys a hidden group, and the node once every group is', async () => {
        const [first, second] = ISSUES[0].issues;
        const { el } = await mount([
            { ...ISSUES[0], issues: [{ ...first, hidden: true }, second] },
        ]);
        const checkbox = () => all<HTMLInputElement>(el, 'input')[0];
        expect(all(el, 'li.hidden')).toHaveLength(0);
        expect(
            all(el, '.group.hidden').map((g) => g.textContent?.trim()),
        ).toEqual([first.message]);
        expect(all(el, '.row')[0].style.backgroundColor).not.toBe('');

        await userEvent.click(checkbox());
        expect(texts(el, '.messages > li')).toEqual([second.message]);
        expect(all(el, 'button')).toHaveLength(3);

        el.items = [
            {
                ...ISSUES[0],
                issues: [
                    { ...first, hidden: true },
                    { ...second, hidden: true },
                ],
            },
        ];
        await el.updateComplete;
        expect(texts(el, '.name')).toEqual([]);
        await userEvent.click(checkbox());
        expect(all(el, 'li.hidden')).toHaveLength(1);
        expect(all(el, '.group.hidden')).toHaveLength(2);
    });

    it('names its buttons, by what pressing them does', async () => {
        const { el } = await mount();
        const buttons = all(el, 'button');
        expect(buttons.map(({ title }) => title)).toEqual([
            'Turn on the lamp',
            'Open Editor',
            'Hide',
            'Hide',
            'Front door tag',
            'Open Editor',
            'Show',
        ]);
    });

    it('finds a node from its name', async () => {
        const { el } = await mount([
            { ...ISSUES[0], locked: true },
            { ...ISSUES[1], missing: true },
        ]);
        const heard = vi.fn();
        el.addEventListener('issue-find', (e) =>
            heard((e as CustomEvent).detail),
        );
        const [name, gone] = all<HTMLButtonElement>(el, 'button.name');
        expect([name.title, name.ariaLabel]).toEqual([
            'Turn on the lamp',
            'Find in Workspace: Turn on the lamp',
        ]);
        expect(gone.disabled).toBe(true);
        await userEvent.click(name);
        expect(heard.mock.calls).toEqual([[{ id: 'action' }]]);
    });

    it('tells which button was pressed, and changes nothing itself', async () => {
        const { el } = await mount();
        const heard: unknown[] = [];
        for (const type of ['issue-edit', 'issue-find', 'issue-toggle']) {
            el.addEventListener(type, (e) =>
                heard.push([type, (e as CustomEvent).detail]),
            );
        }
        const buttons = all(el, 'button');
        for (const i of [0, 1, 3, 6]) await userEvent.click(buttons[i]);
        expect(heard).toEqual([
            ['issue-find', { id: 'action' }],
            ['issue-edit', { id: 'action' }],
            ['issue-toggle', { id: 'action', type: 'areaId', hide: true }],
            ['issue-toggle', { id: 'tag', type: 'tagId', hide: false }],
        ]);
        expect([buttons[3].title, buttons[6].title]).toEqual(['Hide', 'Show']);
    });

    it('can only hide or show a node that is gone, until it is back', async () => {
        const { el } = await mount([
            { ...ISSUES[0], missing: true },
            { ...ISSUES[1], missing: true },
        ]);
        const disabled = () =>
            all<HTMLButtonElement>(el, 'button').map((b) => b.disabled);
        expect(disabled()).toEqual([
            true,
            true,
            false,
            false,
            true,
            true,
            false,
        ]);

        const toggled = vi.fn();
        el.addEventListener('issue-toggle', (e) =>
            toggled((e as CustomEvent).detail),
        );
        await userEvent.click(all(el, 'button')[2]);
        await userEvent.click(all(el, 'button')[6]);
        expect(toggled.mock.calls).toEqual([
            [{ id: 'action', type: 'entityId', hide: true }],
            [{ id: 'tag', type: 'tagId', hide: false }],
        ]);

        el.items = ISSUES;
        await el.updateComplete;
        expect(disabled()).toEqual(Array(7).fill(false));
    });

    it('offers no editor for a node on a locked flow', async () => {
        const { el } = await mount([{ ...ISSUES[0], locked: true }]);
        expect(all(el, 'button').map(({ title }) => title)).toEqual([
            'Turn on the lamp',
            'Hide',
            'Hide',
        ]);
    });

    it("shows a node's colour and icon, and greys a hidden one", async () => {
        const { el } = await mount([
            { ...ISSUES[0], icon: { url: 'icons/a "b".svg' } },
            ISSUES[1],
        ]);
        const [row, hidden] = all(el, '.row');
        expect(row.style.backgroundColor).toBe('rgb(70, 177, 239)');
        expect(hidden.style.backgroundColor).toBe('');
        const [image, character] = all(el, '.icon');
        expect(image.style.backgroundImage).toBe(
            'url("icons/a%20%22b%22.svg")',
        );
        expect(character.textContent).toBe('\uf02b');
    });

    it('dismisses a notice on its own, without a hide button', async () => {
        const { el } = await mount([NOTICE]);
        const heard = vi.fn();
        el.addEventListener('issue-dismiss', (e) =>
            heard((e as CustomEvent).detail),
        );
        expect(all(el, 'button').map(({ title }) => title)).toEqual([
            'All events',
            'Open Editor',
            'Dismiss upgrade notice',
        ]);
        expect(all<HTMLAnchorElement>(el, 'a')[0].href).toContain(
            '/help/breaking-changes.html',
        );

        await userEvent.click(all(el, '.notice button')[0]);
        expect(heard.mock.calls).toEqual([
            [{ id: 'events', notice: 'client-events' }],
        ]);
    });

    it('shows a notice before it has its labels', async () => {
        const el = document.createElement('ha-ws-issue-list') as HaIssueList;
        el.items = [NOTICE];
        document.body.append(el);
        await el.updateComplete;

        expect(all(el, '.notice button')[0].title).toBe('');
    });

    it('keeps the notices of a node whose issues are hidden', async () => {
        const { el } = await mount(
            [{ ...ISSUES[1], notices: NOTICE.notices }],
            false,
        );

        expect(texts(el, '.name')).toEqual(['Front door tag']);
        expect(texts(el, '.messages > li')).toEqual([
            expect.stringContaining('This node may behave differently.'),
        ]);
    });

    it('leaves out what is hidden until "show hidden" is ticked', async () => {
        const [entity, area] = ISSUES[0].issues;
        const { el, checkbox } = await mount(
            [
                {
                    ...ISSUES[0],
                    flow: { id: 'f1', name: 'Lights' },
                    issues: [{ ...entity, hidden: true }, area],
                },
                { ...ISSUES[1], flow: { id: 'f2', name: 'Doors' } },
            ],
            false,
        );
        expect(checkbox.checked).toBe(false);
        expect(texts(el, 'label')).toEqual(['Show hidden (2)']);
        expect(texts(el, 'h3, .name')).toEqual(['Lights', 'Turn on the lamp']);
        expect(texts(el, '.messages > li')).toEqual([area.message]);

        await userEvent.click(checkbox);
        expect(texts(el, 'h3, .name')).toEqual([
            'Lights',
            'Turn on the lamp',
            'Doors',
            'Front door tag',
        ]);
        expect(texts(el, '.messages > li')).toHaveLength(3);
    });

    it('offers "show hidden" only when something is hidden', async () => {
        const { el } = await mount([ISSUES[0], NOTICE], false);
        expect(all(el, 'input, label')).toEqual([]);
        el.items = ISSUES;
        await el.updateComplete;
        expect(texts(el, 'label')).toEqual(['Show hidden (1)']);
    });

    it('keeps "show hidden" when the issues change', async () => {
        const { el, checkbox } = await mount(ISSUES, false);
        expect(texts(el, '.name')).toEqual(['Turn on the lamp']);
        await userEvent.click(checkbox);
        await userEvent.click(checkbox);

        el.items = ISSUES.map((item) => ({
            ...item,
            issues: item.issues.map((issue) => ({
                ...issue,
                hidden: !issue.hidden,
            })),
        }));
        await el.updateComplete;
        expect(checkbox.checked).toBe(false);
        expect(texts(el, '.name')).toEqual(['Front door tag']);
    });

    it('keeps the focus when another node leaves the list', async () => {
        const { el } = await mount();
        const button = all(el, 'button')[5];
        button.focus();
        el.items = [ISSUES[1]];
        await el.updateComplete;
        expect(all(el, 'button')[1]).toBe(button);
        expect(el.shadowRoot!.activeElement).toBe(button);
    });
});

describe('ha-ws-sidebar-panel', () => {
    it('keeps its sections open or closed when its data changes', async () => {
        const el = document.createElement('ha-ws-sidebar-panel');
        el.labels = LABELS;
        document.body.append(el);
        await el.updateComplete;
        const sections = all(el, 'ha-ws-accordion-item');
        const open = () => sections.map((section) => details(section).open);
        expect(sections.map((s) => summary(s).textContent!.trim())).toEqual([
            'Server',
            'Entity',
            'Device',
            'Issues',
        ]);
        expect(open()).toEqual([false, false, false, false]);

        await userEvent.click(summary(sections[1]));
        await el.openIssues();
        await expect.poll(open).toEqual([false, true, false, true]);
        el.servers = el.devices = el.entities = ENTITIES;
        el.issues = ISSUES;
        await el.updateComplete;
        expect(open()).toEqual([false, true, false, true]);
        expect(
            all(el, 'ha-ws-config-list').map((list) => texts(list, '.name')),
        ).toEqual(Array(3).fill(ENTITIES.map(({ name }) => name)));

        await el.openIssues();
        expect(open()).toEqual([false, true, false, true]);
    });

    it('works before it has its texts', async () => {
        const el = document.createElement('ha-ws-sidebar-panel');
        el.servers = ENTITIES;
        el.issues = ISSUES;
        document.body.append(el);
        await el.openIssues();
        const list = all(el, 'ha-ws-issue-list')[0];
        await userEvent.click(all(list, 'input')[0]);
        expect(texts(list, '.name')).toEqual([
            'Turn on the lamp',
            'Front door tag',
        ]);
        expect(all(list, 'button').map(({ title }) => title)).toEqual([
            'Turn on the lamp',
            '',
            '',
            '',
            'Front door tag',
            '',
            '',
        ]);
        el.issues = [];
        await el.updateComplete;
        await expect.poll(() => texts(list, 'p')).toEqual(['']);
    });
});
