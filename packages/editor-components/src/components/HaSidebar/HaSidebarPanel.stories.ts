import './HaSidebarPanel.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, waitFor } from 'storybook/test';

import {
    accordionDetails as details,
    accordionSummary as summary,
} from '../../test-helpers/accordion.js';
import { host, shadowAll } from '../../test-helpers/play.js';
import {
    ENTITIES,
    ISSUES,
    LABELS,
} from '../../test-helpers/sidebar-samples.js';
import type { ConfigListItem } from './HaConfigList.js';
import type { IssueListItem } from './HaIssueList.js';
import type { HaSidebarPanel } from './HaSidebarPanel.js';

interface Args {
    servers: ConfigListItem[];
    entities: ConfigListItem[];
    devices: ConfigListItem[];
    issues: IssueListItem[];
}

const sections = (canvasElement: HTMLElement) =>
    shadowAll(
        host<HaSidebarPanel>(canvasElement, 'ha-ws-sidebar-panel'),
        'ha-ws-accordion-item',
    );

const meta: Meta<Args> = {
    title: 'Home Assistant/HaSidebarPanel',
    tags: ['autodocs'],
    component: 'ha-ws-sidebar-panel',
    render: (args) => html`
        <div style="width: 315px; height: 500px; border: 1px solid #ccc">
            <ha-ws-sidebar-panel
                .labels=${LABELS}
                .servers=${args.servers}
                .entities=${args.entities}
                .devices=${args.devices}
                .issues=${args.issues}
            ></ha-ws-sidebar-panel>
        </div>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {
    args: {
        servers: [{ id: 'home', name: 'Home Assistant', count: 12 }],
        entities: ENTITIES,
        devices: [{ id: 'garage', name: 'Garage', count: 3 }],
        issues: ISSUES.filter(({ hidden }) => !hidden),
    },
    play: async ({ canvasElement, userEvent }) => {
        const [server, entity, device, issues] = sections(canvasElement);
        for (const section of [server, entity, device, issues]) {
            await expect(details(section).open).toBe(false);
        }
        await userEvent.click(summary(entity));
        await host<HaSidebarPanel>(
            canvasElement,
            'ha-ws-sidebar-panel',
        ).openIssues();
        await waitFor(() => expect(details(issues).open).toBe(true));
        await expect(details(entity).open).toBe(true);
        await expect(details(server).open).toBe(false);
    },
};

const openAll: Story['play'] = async ({ canvasElement, userEvent }) => {
    for (const section of sections(canvasElement)) {
        await userEvent.click(summary(section));
        await waitFor(() => expect(details(section).open).toBe(true));
    }
};

export const Empty: Story = {
    args: { servers: [], entities: [], devices: [], issues: [] },
    play: openAll,
};

export const AllIssuesHidden: Story = {
    args: { ...Default.args, issues: ISSUES },
    play: openAll,
};

export const ManyRows: Story = {
    args: {
        ...Default.args,
        devices: Array.from({ length: 100 }, (_, i) => ({
            id: String(i),
            name: `Device ${i}${i % 5 ? '' : ' with a name that is much too long for the sidebar'}`,
            count: i,
        })),
        issues: ISSUES,
    },
    play: openAll,
};
