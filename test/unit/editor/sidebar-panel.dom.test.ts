// @vitest-environment jsdom
import jQuery from 'jquery';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NodeType } from '../../../src/const';
import { updateConnection } from '../../../src/editor/connection';
import { HomeAssistantEditorEvent } from '../../../src/editor/const';
import type { Issue } from '../../../src/editor/issues';
import { createPanel } from '../../../src/editor/sidebar/panel';

let issues: Partial<Issue>[] = [];
vi.mock('../../../src/editor/issues', () => ({ getIssues: () => issues }));

const published = (nodeId: string, messages: string[], hidden = false) => ({
    nodeId,
    issues: messages.map((message) => ({ type: 'tagId', message, hidden })),
});

/** The editor's nodes, by id */
let nodes: Record<string, any>;
let handlers: Record<string, () => void>;
let lockedFlows: string[];
/** Flow names by id, in tab order */
let flows: Record<string, string>;
let subflows: Record<string, string>;

const notify = vi.fn<(text: HTMLElement, options: object) => void>();
const RED = {
    _: (key: string, args?: object) =>
        key.replace(/^.*:home-assistant\./, '') +
        (args ? JSON.stringify(args) : ''),
    editor: { edit: vi.fn(), editConfig: vi.fn() },
    events: {
        on: (event: string, handler: () => void) => {
            handlers[event] = handler;
        },
        emit: (event: string) => handlers[event]?.(),
    },
    nodes: {
        eachConfig: (visit: (node: any) => boolean) =>
            Object.values(nodes)
                .filter(({ users }) => users)
                .forEach(visit),
        fontAwesome: {
            getIconUnicode: (name: string) =>
                name === 'fa-tag' ? '\uf02b' : undefined,
        },
        node: (id: string) => nodes[id] ?? null,
        workspace: (id: string) =>
            id in flows
                ? { id, label: flows[id], locked: lockedFlows.includes(id) }
                : null,
        subflow: (id: string) =>
            id in subflows ? { id, name: subflows[id] } : null,
        getWorkspaceOrder: () => Object.keys(flows),
        eachSubflow: (visit: (subflow: object) => void) =>
            Object.entries(subflows).forEach(([id, name]) =>
                visit({ id, name }),
            ),
    },
    notify,
    sidebar: { show: vi.fn() },
    utils: { getNodeLabel: (node: any) => node._def.label.call(node) },
    view: { reveal: vi.fn() },
};

const config = (id: string, type: NodeType, props: object) => ({
    [id]: { id, type, users: [], ...props },
});

const node = (id: string, name: string, icon: string) => ({
    [id]: {
        id,
        name,
        type: NodeType.Tag,
        _def: {
            color: '#123456',
            icon,
            label(this: { name: string }) {
                return this.name;
            },
        },
    },
});

beforeEach(() => {
    handlers = {};
    issues = [];
    nodes = {};
    lockedFlows = [];
    flows = { flow: 'Flow 1' };
    subflows = {};
    vi.stubGlobal('RED', RED);
    vi.stubGlobal('$', jQuery);
    nock.disableNetConnect();
});

afterEach(() => {
    nock.cleanAll();
    nock.enableNetConnect();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

const fire = (panel: HTMLElement, event: string, id: string) =>
    panel.dispatchEvent(new CustomEvent(event, { detail: { id } }));

describe('the servers', () => {
    beforeEach(() => {
        nodes = {
            ...config('s2', NodeType.Server, { name: 'Home' }),
            ...config('s1', NodeType.Server, { name: '' }),
            ...config('e1', NodeType.EntityConfig, { name: 'Lamp' }),
        };
    });

    it('are the server configs, by name, or by id without one', () => {
        const panel = createPanel();
        expect(panel.servers).toStrictEqual([
            {
                id: 's2',
                name: 'Home',
                disabled: false,
                connection: undefined,
            },
            {
                id: 's1',
                name: 's1',
                disabled: false,
                connection: undefined,
            },
        ]);
    });

    it('say which of them are disabled', () => {
        Object.assign(nodes.s2, { d: true });
        const panel = createPanel();
        expect(panel.servers.map(({ disabled }) => disabled)).toEqual([
            true,
            false,
        ]);
    });

    it('take what their connection topic says, as it says it', () => {
        updateConnection('homeassistant/connection/s2', { state: 'starting' });
        const panel = createPanel();
        expect(panel.servers[0].connection).toEqual({ state: 'starting' });
        expect(panel.servers[1].connection).toBeUndefined();

        const connected = {
            state: 'connected' as const,
            haVersion: '2026.4.1',
            integrationVersion: '5.1.0',
        };
        updateConnection('homeassistant/connection/s2', connected);
        updateConnection('homeassistant/connection/s1', {
            state: 'disconnected',
        });
        expect(panel.servers.map(({ connection }) => connection)).toEqual([
            connected,
            { state: 'disconnected' },
        ]);
    });

    it('open the editor of their config', () => {
        const panel = createPanel();
        fire(panel, 'config-edit', 's2');
        expect(RED.editor.editConfig).toHaveBeenCalledExactlyOnceWith(
            '',
            NodeType.Server,
            's2',
            '',
        );
    });
});

describe('a change in the workspace', () => {
    const eachConfig = vi.spyOn(RED.nodes, 'eachConfig');

    beforeEach(() => {
        vi.useFakeTimers();
        nodes = {
            ...config('s1', NodeType.Server, { name: 'Garage' }),
            ...node('tag', 'My tag', 'ha-tag.svg'),
        };
        issues = [published('tag', ['Tag old'])];
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        'nodes:add',
        'nodes:remove',
        'nodes:change',
        'workspace:clear',
        'flows:change',
        'flows:add',
        'flows:remove',
        'flows:reorder',
        'subflows:add',
        'subflows:remove',
        'subflows:change',
    ])('updates every list on %s', (event) => {
        const panel = createPanel();
        nodes.s1.name = 'Shed';
        nodes.tag.name = 'Renamed';
        nodes.tag.z = 'flow';
        handlers[event]();
        vi.runAllTimers();
        expect(panel.servers).toMatchObject([{ name: 'Shed' }]);
        expect(panel.issues).toMatchObject([
            { name: 'Renamed', flow: { name: 'Flow 1' } },
        ]);
    });

    it('tells whether the node of an issue is gone or back', () => {
        const panel = createPanel();
        const { tag } = nodes;
        delete nodes.tag;
        handlers['nodes:remove']();
        vi.runAllTimers();
        expect(panel.issues).toMatchObject([{ name: 'tag', missing: true }]);

        nodes.tag = tag;
        handlers['nodes:add']();
        vi.runAllTimers();
        expect(panel.issues).toMatchObject([
            { name: 'My tag', missing: false },
        ]);
    });

    it('updates them once for many changes in a row, and again later', () => {
        eachConfig.mockClear();
        const panel = createPanel();
        const readsPerRefresh = eachConfig.mock.calls.length;
        eachConfig.mockClear();

        handlers['workspace:clear']();
        for (let i = 0; i < 100; i++) handlers['nodes:add']();
        nodes = {};
        expect(eachConfig).not.toHaveBeenCalled();
        vi.runAllTimers();
        expect(eachConfig).toHaveBeenCalledTimes(readsPerRefresh);

        handlers['nodes:remove']();
        vi.runAllTimers();
        expect(eachConfig).toHaveBeenCalledTimes(2 * readsPerRefresh);
        expect(panel.servers).toEqual([]);
    });
});

describe('the issue list', () => {
    const TAG = published('tag', ['Tag old']);

    beforeEach(() => {
        nodes = {
            ...node('tag', 'My tag', 'font-awesome/fa-tag'),
            ...node('zone', 'My zone', 'ha-zone.svg'),
            ...node('odd', 'Odd', 'font-awesome/fa-unknown'),
        };
    });

    it('holds the nodes with issues, and follows an update', () => {
        const panel = createPanel();
        expect(panel.issues).toEqual([]);

        issues = [TAG, published('zone', ['a', 'b'], true)];
        handlers[HomeAssistantEditorEvent.IssuesUpdated]();
        expect(panel.issues).toEqual([
            {
                id: 'tag',
                name: 'My tag',
                issues: TAG.issues,
                missing: false,
                locked: false,
                color: '#123456',
                icon: { character: '\uf02b' },
            },
            {
                id: 'zone',
                name: 'My zone',
                issues: [
                    { type: 'tagId', message: 'a', hidden: true },
                    { type: 'tagId', message: 'b', hidden: true },
                ],
                missing: false,
                locked: false,
                color: '#123456',
                icon: {
                    url: 'icons/node-red-contrib-home-assistant-websocket/ha-zone.svg',
                },
            },
        ]);
    });

    it('orders the nodes by flow tab, then subflows, then config nodes', () => {
        flows = { first: 'Lights', second: 'Doors' };
        subflows = { sub2: 'Zulu', sub1: 'Alpha' };
        const on = (id: string, z: string) => ({
            [id]: { ...node(id, id, 'ha-tag.svg')[id], z },
        });
        const configNode = (id: string, z: string) => ({
            [id]: {
                id,
                name: id,
                z,
                _def: { category: 'config', label: () => id },
            },
        });
        nodes = {
            ...configNode('server', ''),
            ...on('in-zulu', 'sub2'),
            ...on('door', 'second'),
            ...on('lamp', 'first'),
            ...on('in-alpha', 'sub1'),
            // A config node that only one flow can use
            ...configNode('local', 'first'),
            ...on('lock', 'second'),
        };
        issues = [...Object.keys(nodes), 'gone'].map((nodeId) => ({
            ...TAG,
            nodeId,
        }));
        const panel = createPanel();
        expect(panel.issues.map(({ id, flow }) => [flow?.name, id])).toEqual([
            // Nothing says which flow a deleted node was on
            [undefined, 'gone'],
            ['Lights', 'lamp'],
            ['Doors', 'door'],
            ['Doors', 'lock'],
            ['Alpha', 'in-alpha'],
            ['Zulu', 'in-zulu'],
            ['sidebar.issues.global', 'server'],
            ['sidebar.issues.global', 'local'],
        ]);
    });

    it('lists a node that is gone by its id, and one without an icon', () => {
        issues = [
            { ...TAG, nodeId: 'gone' },
            { ...TAG, nodeId: 'odd' },
        ];
        const panel = createPanel();
        expect(panel.issues).toMatchObject([
            { id: 'gone', name: 'gone', issues: TAG.issues, missing: true },
            { id: 'odd', name: 'Odd', icon: undefined, missing: false },
        ]);
    });

    it('tells which nodes are on a locked flow', () => {
        nodes.tag.z = 'flow';
        issues = [TAG, { ...TAG, nodeId: 'zone' }];
        lockedFlows = ['flow'];
        const panel = createPanel();
        expect(panel.issues).toMatchObject([
            { id: 'zone', locked: false },
            { id: 'tag', locked: true },
        ]);
    });

    it('finds and edits a node', () => {
        const panel = createPanel();
        fire(panel, 'issue-find', 'tag');
        expect(RED.view.reveal).toHaveBeenCalledExactlyOnceWith('tag');
        fire(panel, 'issue-edit', 'gone');
        fire(panel, 'issue-edit', 'tag');
        expect(RED.editor.edit).toHaveBeenCalledExactlyOnceWith(nodes.tag);
    });

    it('opens from the count in the header', () => {
        createPanel();
        handlers[HomeAssistantEditorEvent.OpenIssues]();
        expect(RED.sidebar.show).toHaveBeenCalledExactlyOnceWith('ha_sidebar');
    });

    /** Presses a node's hide or show button and gives what the user is told. */
    async function toggle(
        hide: boolean,
        reply: (scope: nock.Interceptor) => unknown,
    ) {
        issues = [TAG, published('<b>', ['Tag old'], !hide)];
        const panel = createPanel();
        reply(
            nock(window.location.origin).post('/homeassistant/issues/hidden', {
                node: '<b>',
                type: 'tagId',
                hidden: hide,
            }),
        );
        panel.dispatchEvent(
            new CustomEvent('issue-toggle', {
                detail: { id: '<b>', type: 'tagId', hide },
            }),
        );
        await vi.waitFor(() => expect(notify).toHaveBeenCalledOnce());
        const [text, options] = notify.mock.calls[0];
        return { panel, text: text.textContent, options };
    }

    it.each([
        [true, 'issue_hidden{"node_id":"<b>"}'],
        [false, 'issue_shown{"node_id":"<b>"}'],
    ])('says so when hiding (%s) is done', async (hide, message) => {
        const { panel, text, options } = await toggle(hide, (request) =>
            request.reply(200, {}),
        );
        expect(text).toBe(`service.issue.${message}`);
        expect(options).toEqual({
            type: 'success',
            id: 'issue<b>',
            timeout: 2000,
        });
        // Only the server's list tells whether it is hidden now
        expect(panel.issues[1].issues[0].hidden).toBe(!hide);
    });

    it.each([
        ['the server fails', true, 500, 'failed_to_hide{"node_id":"<b>"}'],
        [
            'the server fails',
            false,
            500,
            'failed_to_show_issue{"node_id":"<b>"}',
        ],
        ['there is no response', true, 0, 'no_response'],
        [
            'the request is refused',
            false,
            403,
            'unexpected{"status":403,"message":"error"}',
        ],
    ])('says why when %s (hiding: %s)', async (_, hide, status, message) => {
        const { panel, text, options } = await toggle(hide, (request) =>
            status
                ? request.reply(status)
                : request.replyWithError('no connection'),
        );
        expect(text).toBe(`service.issue.${message}`);
        expect(options).toEqual({ type: 'error' });
        expect(panel.issues[1].issues[0].hidden).toBe(!hide);
    });
});
