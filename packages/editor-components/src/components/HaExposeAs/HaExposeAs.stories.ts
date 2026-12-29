import './HaExposeAs.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, type LitElement } from 'lit';
import { expect } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host } from '../../test-helpers/play.js';

const source = installFakeHaDataSource();
source.set('loaded', 'integrationVersion', '2.0.0');

interface Args {
    serverId: string;
    requiresIntegration: boolean;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Expose As',
    args: { serverId: 'loaded', requiresIntegration: true },
    render: ({ serverId, requiresIntegration }) =>
        html`<ha-ws-expose-as
            server-id=${serverId}
            ?requires-integration=${requiresIntegration}
        >
            <label for="expose-as">Expose as</label>
            <input id="expose-as" />
        </ha-ws-expose-as>`,
};
export default meta;

type Story = StoryObj<Args>;

export const Loaded: Story = {
    play: async ({ canvasElement }) => {
        const row = host<LitElement>(canvasElement, 'ha-ws-expose-as');
        await row.updateComplete;
        await expect(row).toBeVisible();
    },
};

export const WithoutTheIntegration: Story = {
    args: { serverId: 'missing' },
    play: async ({ canvasElement }) => {
        const row = host<LitElement>(canvasElement, 'ha-ws-expose-as');
        await row.updateComplete;
        await expect(row).not.toBeVisible();
    },
};
