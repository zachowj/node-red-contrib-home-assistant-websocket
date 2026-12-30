import type {
    UpgradeDialogGroup,
    UpgradeDialogLabels,
} from '../components/HaDialog/HaUpgradeDialog.js';

export const UPGRADE_LABELS: UpgradeDialogLabels = {
    message:
        'This updates all nodes.\nNodes with yellow labels need to be updated.',
    attention: 'Attention',
    locked: 'On locked flows. Unlock a flow to update its nodes.',
    warning: 'Back up your flows first.',
    upgrade: 'Update Nodes',
    cancel: 'Cancel',
};

export const upgradeGroups = (): UpgradeDialogGroup[] => [
    {
        heading: 'Kitchen',
        nodes: [
            {
                id: 'lamp',
                label: 'Turn on the lamp',
                typeLabel: 'action',
                flowId: 'kitchen',
            },
            {
                id: 'temperature',
                label: 'Temperature',
                typeLabel: 'entity',
                flowId: 'kitchen',
                conversion: '→ sensor',
            },
        ],
    },
    {
        heading: 'Configuration nodes',
        nodes: [
            {
                id: 'config',
                label: 'Lamp switch',
                typeLabel: 'ha-entity-config',
            },
        ],
    },
];
