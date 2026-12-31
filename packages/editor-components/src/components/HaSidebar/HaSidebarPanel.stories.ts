import './HaSidebarPanel.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, waitFor } from 'storybook/test';

import { host, shadow, shadowAll } from '../../test-helpers/play.js';
import { ISSUES, LABELS, SERVERS } from '../../test-helpers/sidebar-samples.js';
import type { IssueListItem } from './HaIssueList.js';
import type { ServerStatusItem } from './HaServerStatusList.js';
import type { HaSidebarPanel } from './HaSidebarPanel.js';

interface Args {
    servers: ServerStatusItem[];
    issues: IssueListItem[];
}

const panel = (canvasElement: HTMLElement) =>
    host<HaSidebarPanel>(canvasElement, 'ha-ws-sidebar-panel');

const meta: Meta<Args> = {
    title: 'Home Assistant/HaSidebarPanel',
    tags: ['autodocs'],
    component: 'ha-ws-sidebar-panel',
    render: (args) => html`
        <div style="width: 315px; height: 500px; border: 1px solid #ccc">
            <ha-ws-sidebar-panel
                .labels=${LABELS}
                .servers=${args.servers}
                .issues=${args.issues}
            ></ha-ws-sidebar-panel>
        </div>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {
    args: { servers: SERVERS, issues: ISSUES },
    play: async ({ canvasElement }) => {
        const issues = shadow(panel(canvasElement), 'ha-ws-issue-list');
        await waitFor(() =>
            expect(shadowAll(issues, '.name')[0]).toBeVisible(),
        );
    },
};

export const Empty: Story = {
    args: { servers: [], issues: [] },
    play: async ({ canvasElement }) => {
        const el = panel(canvasElement);
        await waitFor(() => {
            expect(
                shadow(shadow(el, 'ha-ws-server-status-list'), 'p'),
            ).toHaveTextContent('No server configured');
            expect(
                shadow(shadow(el, 'ha-ws-issue-list'), 'p'),
            ).toHaveTextContent('No issues found');
        });
    },
};

export const ManyServers: Story = {
    args: {
        ...Default.args,
        servers: Array.from({ length: 12 }, (_, i) => ({
            ...SERVERS[i % SERVERS.length],
            id: String(i),
        })),
    },
};
