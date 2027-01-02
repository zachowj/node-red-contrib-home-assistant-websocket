import '@ha-websocket/editor-components/components/HaSidebar/HaSidebarPanel';

import type { IssueListItem } from '@ha-websocket/editor-components/components/HaSidebar/HaIssueList';
import type { ServerStatusItem } from '@ha-websocket/editor-components/components/HaSidebar/HaServerStatusList';
import type {
    HaSidebarPanel,
    SidebarPanelLabels,
} from '@ha-websocket/editor-components/components/HaSidebar/HaSidebarPanel';
import { EditorRED } from 'node-red';

import { NodeType } from '../../const';
import { getConnection } from '../connection';
import { HomeAssistantEditorEvent } from '../const';
import { i18n, i18nPlain } from '../i18n';
import { isLocked } from '../isLocked';
import { getIssues, Issue } from '../issues';
import { adminPost, AdminRequestError } from '../node-red/requests';
import { noticeSection } from './noticeSections';

declare const RED: EditorRED;

const ICONS_URL = 'icons/node-red-contrib-home-assistant-websocket/';
const FONT_AWESOME = 'font-awesome/';
/** The heading of the config nodes: no flow has an empty id */
const GLOBAL_FLOW_ID = '';

function getServers(): ServerStatusItem[] {
    const servers: ServerStatusItem[] = [];
    RED.nodes.eachConfig((node: any) => {
        if (node.type === NodeType.Server) {
            servers.push({
                id: node.id,
                name: node.name || node.id,
                disabled: node.d === true,
                connection: getConnection(node.id),
            });
        }
        return true;
    });

    return servers.sort((a, b) => a.name.localeCompare(b.name));
}

function getIcon(icon: unknown): IssueListItem['icon'] {
    if (typeof icon !== 'string') return undefined;
    if (!icon.startsWith(FONT_AWESOME)) return { url: ICONS_URL + icon };
    // The icon classes don't reach into a component, but the font does
    const character = RED.nodes.fontAwesome.getIconUnicode(
        icon.slice(FONT_AWESOME.length),
    );
    return character ? { character } : undefined;
}

function toListItem(
    { nodeId, issues, notices }: Issue,
    flows: Flow[],
): IssueListItem {
    // None when the node is deleted and that isn't deployed yet
    const node = RED.nodes.node(nodeId) as any;
    const flowId = node?._def.category === 'config' ? GLOBAL_FLOW_ID : node?.z;
    return {
        id: nodeId,
        name: node ? RED.utils.getNodeLabel(node, nodeId) : nodeId,
        issues,
        notices: notices?.map((notice) => ({
            ...notice,
            section: noticeSection(notice.id, node?.type),
        })),
        flow: flows.find(({ id }) => id === flowId),
        missing: !node,
        locked: isLocked(node),
        color: node?._def.color,
        icon: getIcon(node?._def.icon),
    };
}

type Flow = NonNullable<IssueListItem['flow']>;

/**
 * The headings of the issue list, in its order: the flows as their tabs are,
 * the subflows by name, then the config nodes.
 */
function getFlows(): Flow[] {
    // Typed as objects, but they are ids
    const order = RED.nodes.getWorkspaceOrder() as unknown as string[];
    const tabs = order.map((id) => ({
        id,
        name: (RED.nodes.workspace(id) as any).label,
    }));
    const subflows: Flow[] = [];
    RED.nodes.eachSubflow(({ id, name }: any) => {
        subflows.push({ id, name });
        return true;
    });

    return [
        ...tabs,
        ...subflows.sort((a, b) => a.name.localeCompare(b.name)),
        {
            id: GLOBAL_FLOW_ID,
            name: i18n('home-assistant.sidebar.issues.global'),
        },
    ];
}

/** The nodes with issues, those of a flow together. A gone node has none. */
function getIssueItems(): IssueListItem[] {
    const flows = getFlows();
    const position = ({ flow }: IssueListItem) =>
        flows.findIndex(({ id }) => id === flow?.id);

    return getIssues()
        .map((issue) => toListItem(issue, flows))
        .sort((a, b) => position(a) - position(b));
}

/** Shows `message` as text: `RED.notify` takes a string as HTML. */
function notify(
    message: string,
    options: { type: string; id?: string; timeout?: number },
) {
    const text = document.createElement('p');
    text.textContent = message;
    RED.notify(text as any, options as any);
}

const issueText = (key: string, args?: Record<string, string | number>) =>
    i18nPlain(`home-assistant.service.issue.${key}`, args);

function failureText(
    error: AdminRequestError,
    nodeId: string,
    hide: boolean,
): string {
    switch (error.status) {
        case 500:
            return issueText(hide ? 'failed_to_hide' : 'failed_to_show_issue', {
                node_id: nodeId,
            });
        case 0:
            return issueText('no_response');
        default:
            return issueText('unexpected', {
                status: error.status,
                message: error.textStatus,
            });
    }
}

/**
 * Hides a node's issues of a type, or shows them again. The server then sends
 * the list of issues, and only that changes the panel.
 */
async function setHidden(nodeId: string, type: string, hide: boolean) {
    try {
        await adminPost('homeassistant/issues/hidden', {
            node: nodeId,
            type,
            hidden: hide,
        });
    } catch (error) {
        notify(failureText(error as AdminRequestError, nodeId, hide), {
            type: 'error',
        });
        return;
    }
    const message = issueText(hide ? 'issue_hidden' : 'issue_shown', {
        node_id: nodeId,
    });
    notify(message, { type: 'success', id: `issue${nodeId}`, timeout: 2000 });
}

/** Like `setHidden`, the panel changes once the server sends the list. */
async function dismissNotice(nodeId: string, notice: string) {
    try {
        await adminPost('homeassistant/issues/notices/dismiss', {
            node: nodeId,
            notice,
        });
    } catch {
        notify(
            i18nPlain(
                'home-assistant.service.upgrade_notice.failed_to_dismiss',
            ),
            {
                type: 'error',
            },
        );
    }
}

function getLabels(): SidebarPanelLabels {
    const text = (key: string) => i18n(`home-assistant.sidebar.${key}`);
    return {
        servers: {
            none: text('server.none'),
            notDeployed: text('server.not_deployed'),
            disabled: text('server.disabled'),
            connected: text('server.connected'),
            starting: text('server.starting'),
            disconnected: text('server.disconnected'),
            homeAssistant: text('server.home_assistant'),
            integration: text('server.integration'),
            notInstalled: text('server.not_installed'),
        },
        issueList: {
            title: text('stacks.issues'),
            empty: text('stacks.no_issues'),
            showHidden: text('issues.show_hidden'),
            edit: text('issues.open_editor'),
            find: text('issues.find_node'),
            hide: text('issues.hide_issue'),
            show: text('issues.show_issue'),
            dismiss: i18n('home-assistant.service.upgrade_notice.dismiss'),
            readMore: i18n('home-assistant.service.upgrade_notice.read_more'),
        },
    };
}

// What changes the lists: a node's name and flow, whether it exists, a flow's
// name and place
const WORKSPACE_EVENTS = [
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
];

/** The sidebar's content, which follows the workspace. */
export function createPanel(): HaSidebarPanel {
    const panel = document.createElement('ha-ws-sidebar-panel');
    panel.labels = getLabels();

    const onId = <T extends { id: string }>(
        event: string,
        handler: (detail: T) => void,
    ) =>
        panel.addEventListener(event, (e) =>
            handler((e as CustomEvent<T>).detail),
        );
    onId('config-edit', ({ id }) => {
        const config = RED.nodes.node(id) as any;
        if (config) RED.editor.editConfig('', config.type, id, '');
    });
    onId('issue-find', ({ id }) => RED.view.reveal(id));
    onId('issue-edit', ({ id }) => {
        const node = RED.nodes.node(id);
        if (node) RED.editor.edit(node as any);
    });
    onId<{ id: string; notice: string }>('issue-dismiss', ({ id, notice }) =>
        dismissNotice(id, notice),
    );
    onId<{ id: string; type: string; hide: boolean }>(
        'issue-toggle',
        ({ id, type, hide }) => setHidden(id, type, hide),
    );

    const refreshServers = () => {
        panel.servers = getServers();
    };
    const refreshIssues = () => {
        panel.issues = getIssueItems();
    };
    let refreshTimer: number | undefined;
    const refresh = () => {
        refreshTimer = undefined;
        refreshServers();
        refreshIssues();
    };
    refresh();

    RED.events.on(HomeAssistantEditorEvent.OpenIssues, () => {
        RED.sidebar.show('ha_sidebar');
    });
    RED.events.on(HomeAssistantEditorEvent.ConnectionUpdated, refreshServers);
    RED.events.on(HomeAssistantEditorEvent.IssuesUpdated, refreshIssues);
    for (const event of WORKSPACE_EVENTS) {
        // An import or a flow load has an event for every node
        RED.events.on(event, () => {
            refreshTimer ??= window.setTimeout(refresh, 50);
        });
    }

    return panel;
}
