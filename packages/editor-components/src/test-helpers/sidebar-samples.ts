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
