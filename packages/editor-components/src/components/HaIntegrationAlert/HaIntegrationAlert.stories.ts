import './HaIntegrationAlert.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html, type LitElement } from 'lit';
import { expect } from 'storybook/test';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import { host, shadow } from '../../test-helpers/play.js';

const source = installFakeHaDataSource();
source.set('missing', 'entities', {});
source.set('old', 'entities', {});
source.set('old', 'integrationVersion', '1.0.0');

interface Args {
    serverId: string;
    entityConfigSelected?: boolean;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Integration Alert',
    args: { serverId: 'missing' },
    render: ({ serverId, entityConfigSelected }) =>
        html`<ha-ws-integration-alert
            min-version="1.6.0"
            server-id=${serverId}
            .entityConfigSelected=${entityConfigSelected}
        ></ha-ws-integration-alert>`,
};
export default meta;

type Story = StoryObj<Args>;

/** The banner says `text`. */
const says =
    (text: RegExp): Story['play'] =>
    async ({ canvasElement }) => {
        const alert = host<LitElement>(
            canvasElement,
            'ha-ws-integration-alert',
        );
        await alert.updateComplete;
        const banner = shadow(alert, 'ha-ws-alert');
        await expect(banner.textContent).toMatch(text);
    };

export const NotLoaded: Story = { play: says(/isn't loaded/) };

export const Outdated: Story = {
    args: { serverId: 'old' },
    play: says(/requires Node-RED Companion version 1.6.0\+/),
};

export const NoServer: Story = {
    args: { serverId: '' },
    play: says(/Select a Home Assistant server/),
};

export const NoEntityConfig: Story = {
    args: { serverId: '', entityConfigSelected: false },
    play: says(/Select an entity config/),
};
