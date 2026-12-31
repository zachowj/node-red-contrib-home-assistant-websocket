/** Sample data for the sidebar's stories and tests. */
import type { IssueListItem } from '../components/HaSidebar/HaIssueList.js';
import type { ServerStatusItem } from '../components/HaSidebar/HaServerStatusList.js';
import type { SidebarPanelLabels } from '../components/HaSidebar/HaSidebarPanel.js';

export const LABELS: SidebarPanelLabels = {
    servers: {
        none: 'No server configured',
        notDeployed: 'not deployed',
        disabled: 'disabled',
        connected: 'connected',
        starting: 'starting',
        disconnected: 'disconnected',
        homeAssistant: 'Home Assistant',
        integration: 'Integration',
        notInstalled: 'not installed',
    },
    issueList: {
        title: 'Issues',
        empty: 'No issues found',
        showHidden: 'Show hidden',
        edit: 'Open Editor',
        find: 'Find in Workspace',
        hide: 'Hide',
        show: 'Show',
        dismiss: 'Dismiss upgrade notice',
        readMore: 'Breaking changes',
    },
};

/** A server per kind of block: running, never deployed, and cut off */
export const SERVERS: ServerStatusItem[] = [
    {
        id: 'home',
        name: 'Home Assistant',
        connection: {
            state: 'connected',
            haVersion: '2026.12.1',
            integrationVersion: '5.1.0',
        },
    },
    { id: 'new', name: 'New server' },
    {
        id: 'cabin',
        name: 'Cabin',
        connection: { state: 'disconnected', haVersion: '2026.11.3' },
    },
];

export const ISSUES: IssueListItem[] = [
    {
        id: 'action',
        name: 'Turn on the lamp',
        issues: [
            {
                type: 'entityId',
                message: 'Entity light.gone not found',
                hidden: false,
            },
            {
                type: 'areaId',
                message: 'Target area attic not found',
                hidden: false,
            },
        ],
        missing: false,
        color: '#46b1ef',
        icon: { character: '\uf0ac' },
    },
    {
        id: 'tag',
        name: 'Front door tag',
        issues: [
            {
                type: 'tagId',
                message: 'Tag front_door not found',
                hidden: true,
            },
        ],
        missing: false,
        color: '#5bcbf7',
        icon: { character: '\uf02b' },
    },
];

/** A node with an upgrade notice and no other issue */
export const NOTICE: IssueListItem = {
    id: 'events',
    name: 'All events',
    issues: [],
    notices: [
        { id: 'client-events', message: 'This node may behave differently.' },
    ],
    missing: false,
    color: '#46b1ef',
    icon: { character: '\uf0ac' },
};
