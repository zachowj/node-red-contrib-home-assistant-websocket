import './HaHelpBar.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';

import { host, shadowAll } from '../../test-helpers/play.js';
import type { HelpBarLabels } from './HaHelpBar.js';

interface Args {
    page?: string;
    labels: HelpBarLabels;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaHelpBar',
    tags: ['autodocs'],
    component: 'ha-ws-help-bar',
    args: {
        page: 'api',
        labels: {
            title: 'Looking for help?',
            documentation: 'Documentation',
            discussions: 'Github Discussions',
            discord: 'Join Discord',
        },
    },
    render: (args) => html`
        <ha-ws-help-bar
            .page=${args.page}
            .labels=${args.labels}
        ></ha-ws-help-bar>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const NodePage: Story = {
    play: async ({ canvasElement }) => {
        const [documentation] = shadowAll(
            host(canvasElement, 'ha-ws-help-bar'),
            'a',
        );
        await expect(documentation).toHaveAttribute(
            'href',
            expect.stringMatching(/\/node\/api\.html$/),
        );
    },
};

/** The documentation link goes to the home page */
export const WithoutPage: Story = {
    args: { page: undefined },
};
