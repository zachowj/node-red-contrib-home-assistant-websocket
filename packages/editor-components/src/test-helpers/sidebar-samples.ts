/** Sample data for the sidebar's stories and tests. */
import type { ConfigListItem } from '../components/HaSidebar/HaConfigList.js';
import type { IssueListItem } from '../components/HaSidebar/HaIssueList.js';
import type { SidebarPanelLabels } from '../components/HaSidebar/HaSidebarPanel.js';

export const LABELS: SidebarPanelLabels = {
    servers: 'Server',
    entities: 'Entity',
    devices: 'Device',
    issues: 'Issues',
    entityType: 'Type',
    searchUsers: 'Find uses',
    issueList: {
        empty: 'No issues found',
        showHidden: 'Show Hidden',
        edit: 'Open Editor',
        find: 'Find in Workspace',
        hide: 'Hide',
        show: 'Show',
        dismiss: 'Dismiss upgrade notice',
        readMore: 'Breaking changes',
    },
};

export const ENTITIES: ConfigListItem[] = [
    { id: 'door', name: 'Front door', count: 2, type: 'binary_sensor' },
    { id: 'lamp', name: 'Porch lamp', count: 1, type: 'switch' },
    { id: 'pump', name: 'Pump', count: 0, type: 'switch' },
];

export const ISSUES: IssueListItem[] = [
    {
        id: 'action',
        name: 'Turn on the lamp',
        messages: [
            'Entity light.gone not found',
            'Target area attic not found',
        ],
        hidden: false,
        missing: false,
        color: '#46b1ef',
        icon: { character: '\uf0ac' },
    },
    {
        id: 'tag',
        name: 'Front door tag',
        messages: ['Tag front_door not found'],
        hidden: true,
        missing: false,
        color: '#5bcbf7',
        icon: { character: '\uf02b' },
    },
];

/** A node with an upgrade notice and no other issue */
export const NOTICE: IssueListItem = {
    id: 'events',
    name: 'All events',
    messages: [],
    notices: [
        { id: 'client-events', message: 'This node may behave differently.' },
    ],
    hidden: false,
    missing: false,
    color: '#46b1ef',
    icon: { character: '\uf0ac' },
};
