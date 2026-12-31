import '@ha-websocket/editor-components/components/HaSidebar/HaSidebarPanel';

import type { ConfigListItem } from '@ha-websocket/editor-components/components/HaSidebar/HaConfigList';
import type { IssueListItem } from '@ha-websocket/editor-components/components/HaSidebar/HaIssueList';
import type {
    HaSidebarPanel,
    SidebarPanelLabels,
} from '@ha-websocket/editor-components/components/HaSidebar/HaSidebarPanel';
import { EditorRED } from 'node-red';

import { NodeType } from '../../const';
import { HomeAssistantEditorEvent } from '../const';
import { i18n, i18nPlain } from '../i18n';
import { isLocked } from '../isLocked';
import { getIssues, Issue } from '../issues';
import { adminPost, AdminRequestError } from '../node-red/requests';

declare const RED: EditorRED;

const ICONS_URL = 'icons/node-red-contrib-home-assistant-websocket/';
const FONT_AWESOME = 'font-awesome/';

function getConfigs(type: NodeType): ConfigListItem[] {
    const configs: ConfigListItem[] = [];
    RED.nodes.eachConfig((node: any) => {
        if (node.type === type) {
            configs.push({
                id: node.id,
                name: node.name || node.id,
                count: node.users.length,
                type: node.entityType,
            });
        }
        return true;
    });

    return configs.sort((a, b) => a.name.localeCompare(b.name));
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

function toListItem({ nodeId, issues, notices }: Issue): IssueListItem {
    // None when the node is deleted and that isn't deployed yet
    const node = RED.nodes.node(nodeId) as any;
    return {
        id: nodeId,
        name: node ? RED.utils.getNodeLabel(node, nodeId) : nodeId,
        issues,
        notices,
        missing: !node,
        locked: isLocked(node),
        color: node?._def.color,
        icon: getIcon(node?._def.icon),
    };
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
        servers: i18n('home-assistant.common.server'),
        entities: i18n('editor-components.common.kind.entity'),
        devices: i18n('editor-components.common.kind.device'),
        issues: text('stacks.issues'),
        entityType: i18n('home-assistant.common.type'),
        searchUsers: text('configs.search_users'),
        issueList: {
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

// What changes the lists: a node's name, whether it exists, a config's users
const WORKSPACE_EVENTS = [
    'nodes:add',
    'nodes:remove',
    'nodes:change',
    'workspace:clear',
    'flows:change',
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
    onId('config-search', ({ id }) => RED.search.show(id));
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

    const refreshConfigs = () => {
        panel.servers = getConfigs(NodeType.Server);
        panel.entities = getConfigs(NodeType.EntityConfig);
        panel.devices = getConfigs(NodeType.DeviceConfig);
    };
    const refreshIssues = () => {
        panel.issues = getIssues().map(toListItem);
    };
    let refreshTimer: number | undefined;
    const refresh = () => {
        refreshTimer = undefined;
        refreshConfigs();
        refreshIssues();
    };
    refresh();

    RED.events.on(HomeAssistantEditorEvent.OpenIssues, () => {
        RED.sidebar.show('ha_sidebar');
        panel.openIssues();
    });
    RED.events.on(HomeAssistantEditorEvent.IssuesUpdated, refreshIssues);
    for (const event of WORKSPACE_EVENTS) {
        // An import or a flow load has an event for every node
        RED.events.on(event, () => {
            refreshTimer ??= window.setTimeout(refresh, 50);
        });
    }

    return panel;
}
