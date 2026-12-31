import './HaUpgradeDialog.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    buttonNamed,
    host,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import {
    UPGRADE_LABELS,
    upgradeGroups,
} from '../../test-helpers/upgrade-dialog.js';
import type { HaUpgradeDialog, UpgradeDialogGroup } from './HaUpgradeDialog.js';

interface Args {
    groups: UpgradeDialogGroup[];
    lockedGroups: UpgradeDialogGroup[];
    onUpgrade: () => void;
    onReveal: (detail: { id: string }) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaUpgradeDialog',
    tags: ['autodocs'],
    component: 'ha-ws-upgrade-dialog',
    args: {
        groups: upgradeGroups(),
        lockedGroups: [],
        onUpgrade: fn(),
        onReveal: fn(),
    },
    render: (args) => html`
        <button
            @click=${(e: Event) => {
                const button = e.target as HTMLElement;
                (button.nextElementSibling as HaUpgradeDialog).open = true;
            }}
        >
            Open
        </button>
        <ha-ws-upgrade-dialog
            heading="Update Home Assistant Nodes"
            .labels=${UPGRADE_LABELS}
            .groups=${args.groups}
            .lockedGroups=${args.lockedGroups}
            @upgrade-nodes=${() => args.onUpgrade()}
            @reveal-node=${(e: CustomEvent) => args.onReveal(e.detail)}
        ></ha-ws-upgrade-dialog>
    `,
};

export default meta;
type Story = StoryObj<Args>;

async function openIn(canvasElement: HTMLElement) {
    host<HTMLButtonElement>(canvasElement, 'button').click();
    const el = host<HaUpgradeDialog>(canvasElement, 'ha-ws-upgrade-dialog');
    const dialog = shadow(el, 'ha-ws-dialog');
    await waitFor(() =>
        expect(shadow<HTMLDialogElement>(dialog, 'dialog').open).toBe(true),
    );
    return { el, dialog };
}

export const Default: Story = {
    play: async ({ canvasElement, userEvent, args }) => {
        const { el, dialog } = await openIn(canvasElement);
        await userEvent.click(shadowAll(el, 'li button')[0]);
        await expect(args.onReveal).toHaveBeenLastCalledWith({ id: 'lamp' });
        const buttons = shadowAll<HTMLButtonElement>(dialog, 'button');
        await userEvent.click(buttonNamed(buttons, 'Update Nodes'));
        await expect(args.onUpgrade).toHaveBeenCalledOnce();
        await userEvent.click(buttonNamed(buttons, 'Cancel'));
        await waitFor(() => expect(el.open).toBe(false));
    },
};

export const LongList: Story = {
    args: {
        groups: ['Kitchen', 'Garage'].map((heading) => ({
            heading,
            nodes: Array.from({ length: 20 }, (_, i) => ({
                id: `${heading}-${i}`,
                label: `Node ${i + 1}`,
                typeLabel: 'action',
                flowId: heading,
            })),
        })),
    },
    play: async ({ canvasElement }) => {
        const { el } = await openIn(canvasElement);
        const list = shadow(el, '.list');
        await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
        await expect(list.scrollTop).toBe(0);
    },
};

export const LockedFlows: Story = {
    args: {
        lockedGroups: [
            {
                heading: 'Garage',
                nodes: [
                    {
                        id: 'door',
                        label: 'Open the door',
                        typeLabel: 'action',
                        flowId: 'garage',
                    },
                ],
            },
        ],
    },
    play: async ({ canvasElement }) => {
        const { el } = await openIn(canvasElement);
        await expect(shadow(el, '.locked h3').textContent).toBe('Garage');
    },
};

export const MayBehaveDifferently: Story = {
    args: {
        groups: [
            {
                heading: 'Flow 1',
                nodes: [
                    {
                        id: 'events',
                        label: 'All events',
                        typeLabel: 'events: all',
                        flowId: 'flow1',
                        notice: 'may behave differently',
                    },
                ],
            },
        ],
    },
    play: async ({ canvasElement }) => {
        const { el } = await openIn(canvasElement);
        await expect(shadow(el, '.notice').textContent).toBe(
            'may behave differently',
        );
    },
};
