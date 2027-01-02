import './HaSidebarPanel.js';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
    ISSUES,
    LABELS,
    NOTICE,
    SERVERS,
} from '../../test-helpers/sidebar-samples.js';
import type { HaIssueList } from './HaIssueList.js';
import type { ServerStatusItem } from './HaServerStatusList.js';

afterEach(() => {
    document.body.innerHTML = '';
});

const all = <T extends Element = HTMLElement>(
    el: Element,
    selector: string,
) => [...el.shadowRoot!.querySelectorAll<T>(selector)];
const texts = (el: Element, selector: string) =>
    all(el, selector).map((found) => found.textContent!.trim());

describe('ha-ws-server-status-list', () => {
    async function mount(items = SERVERS) {
        const el = document.createElement('ha-ws-server-status-list');
        el.items = items;
        el.labels = LABELS.servers;
        document.body.append(el);
        await el.updateComplete;
        const update = async (next: typeof items) => {
            el.items = next;
            await el.updateComplete;
        };
        return { el, update };
    }
    /** What each block reads, line by line */
    const blocks = (el: Element) =>
        all(el, 'button').map((button) =>
            [...button.querySelectorAll('.name, .state, .version')].map(
                (line) => line.textContent!.replace(/\s+/g, ' ').trim(),
            ),
        );
    const server = (connection?: ServerStatusItem['connection']) => [
        { id: 's', name: 'Home', connection },
    ];

    it('shows a block per server, in the order given', async () => {
        const { el } = await mount([
            {
                id: 'b',
                name: '<b>B</b>',
                connection: {
                    state: 'connected',
                    haVersion: '2026.4.1',
                    integrationVersion: '5.1.0',
                },
            },
            { id: 'a', name: 'A' },
        ]);
        expect(blocks(el)).toEqual([
            [
                '<b>B</b>',
                'connected',
                'Home Assistant 2026.4.1',
                'Integration 5.1.0',
            ],
            ['A', 'not deployed'],
        ]);
        expect(all(el, 'b, p')).toEqual([]);
    });

    it('says the integration is not installed only once connected', async () => {
        const { el, update } = await mount(
            server({ state: 'connected', haVersion: '2026.4.1' }),
        );
        expect(blocks(el)[0]).toEqual([
            'Home',
            'connected',
            'Home Assistant 2026.4.1',
            'Integration not installed',
        ]);
        await update(server({ state: 'starting', haVersion: '2026.4.1' }));
        expect(blocks(el)[0]).toEqual([
            'Home',
            'starting',
            'Home Assistant 2026.4.1',
        ]);
        await update(server({ state: 'disconnected' }));
        expect(blocks(el)[0]).toEqual(['Home', 'disconnected']);
    });

    it('tells which server was pressed', async () => {
        const { el } = await mount();
        const heard = vi.fn();
        el.addEventListener('config-edit', (e) =>
            heard((e as CustomEvent).detail),
        );
        await userEvent.click(all(el, 'button')[1]);
        expect(heard.mock.calls).toEqual([[{ id: SERVERS[1].id }]]);
    });

    it('says that a server is disabled, and no more of it', async () => {
        const { el } = await mount([
            {
                id: 's',
                name: 'Home',
                disabled: true,
                connection: { state: 'disconnected', haVersion: '2026.4.1' },
            },
        ]);
        expect(blocks(el)).toEqual([['Home', 'disabled']]);
    });

    it('says when no server is configured', async () => {
        const { el } = await mount([]);
        expect(texts(el, 'p')).toEqual(['No server configured']);
        expect(all(el, 'ul, button')).toEqual([]);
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

    it('links a notice to its section', async () => {
        const [notice] = NOTICE.notices!;
        const { el } = await mount([
            {
                ...NOTICE,
                notices: [{ ...notice, section: 'events-all-client-events' }],
            },
        ]);

        expect(all<HTMLAnchorElement>(el, 'a')[0].href).toMatch(
            /breaking-changes\.html#events-all-client-events$/,
        );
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

    it('says no issues are found while all of them are hidden', async () => {
        const hidden = ISSUES.map((item) => ({
            ...item,
            notices: [],
            issues: [{ type: 'x', message: 'x', hidden: true }],
        }));
        const { el, checkbox } = await mount(hidden, false);
        expect(texts(el, 'p')).toEqual(['No issues found']);
        await userEvent.click(checkbox);
        expect(texts(el, 'p')).toEqual([]);
    });

    it('has its heading in one row with "show hidden", also with nothing to list', async () => {
        const { el, checkbox } = await mount(ISSUES, false);
        expect(texts(el, '.header > h2')).toEqual(['Issues']);
        expect(all(el, '.header')[0].contains(checkbox)).toBe(true);
        const box = (selector: string) =>
            all(el, selector)[0].getBoundingClientRect();
        expect(box('label').left).toBeGreaterThan(box('h2').right);
        expect(box('label').right).toBeCloseTo(box('.header').right - 10, 0);

        el.items = [];
        await el.updateComplete;
        expect(texts(el, '.header')).toEqual(['Issues']);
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
    it('shows the servers and then the issues, without opening anything', async () => {
        const el = document.createElement('ha-ws-sidebar-panel');
        el.labels = LABELS;
        el.servers = SERVERS;
        el.issues = ISSUES;
        document.body.append(el);
        await el.updateComplete;

        const [servers, issues] = [...el.shadowRoot!.children];
        expect([servers.localName, issues.localName]).toEqual([
            'ha-ws-server-status-list',
            'ha-ws-issue-list',
        ]);
        await expect.poll(() => texts(servers, '.name')).toHaveLength(3);
        expect(texts(issues, '.name')).toEqual(['Turn on the lamp']);
        expect(all(issues, '.name')[0].checkVisibility()).toBe(true);
    });

    it('works before it has its texts', async () => {
        const el = document.createElement('ha-ws-sidebar-panel');
        el.servers = SERVERS;
        el.issues = ISSUES;
        document.body.append(el);
        await el.updateComplete;
        const list = all(el, 'ha-ws-issue-list')[0] as HaIssueList;
        await list.updateComplete;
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
