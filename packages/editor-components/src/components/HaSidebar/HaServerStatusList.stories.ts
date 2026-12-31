import './HaServerStatusList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { host, shadow, shadowAll } from '../../test-helpers/play.js';
import { LABELS, SERVERS } from '../../test-helpers/sidebar-samples.js';
import type { ServerStatusItem } from './HaServerStatusList.js';

interface Args {
    items: ServerStatusItem[];
    onEdit: (detail: { id: string }) => void;
}

const texts = (canvasElement: HTMLElement, selector: string) =>
    shadowAll(host(canvasElement, 'ha-ws-server-status-list'), selector).map(
        (el) => el.textContent!.trim(),
    );

const meta: Meta<Args> = {
    title: 'Home Assistant/HaServerStatusList',
    tags: ['autodocs'],
    component: 'ha-ws-server-status-list',
    args: { onEdit: fn() },
    render: (args) => html`
        <ha-ws-server-status-list
            style="width: 300px"
            .labels=${LABELS.servers}
            .items=${args.items}
            @config-edit=${(e: CustomEvent) => args.onEdit(e.detail)}
        ></ha-ws-server-status-list>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {
    args: { items: SERVERS },
    play: async ({ canvasElement, userEvent, args }) => {
        await expect(texts(canvasElement, '.state')).toEqual([
            'connected',
            'not deployed',
            'disconnected',
        ]);
        const el = host(canvasElement, 'ha-ws-server-status-list');
        await userEvent.click(shadowAll(el, 'button')[0]);
        await expect(args.onEdit).toHaveBeenLastCalledWith({ id: 'home' });
    },
};

export const Starting: Story = {
    args: {
        items: [
            {
                id: 'home',
                name: 'Home Assistant',
                connection: { state: 'starting', haVersion: '2026.12.1' },
            },
        ],
    },
    play: async ({ canvasElement }) => {
        await expect(texts(canvasElement, '.state')).toEqual(['starting']);
    },
};

export const WithoutIntegration: Story = {
    args: {
        items: [
            {
                id: 'home',
                name: 'A server with a name much too long for the sidebar',
                connection: { state: 'connected', haVersion: '2026.12.1' },
            },
        ],
    },
    play: async ({ canvasElement }) => {
        await expect(texts(canvasElement, '.version')[1]).toContain(
            'not installed',
        );
    },
};

export const NoServer: Story = {
    args: { items: [] },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-server-status-list');
        await expect(shadow(el, 'p')).toHaveTextContent('No server configured');
    },
};
