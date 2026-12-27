import './HaAlert.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect } from 'storybook/test';

import { host } from '../../test-helpers/play.js';
import type { AlertType } from './HaAlert.js';

interface Args {
    type: AlertType;
    message: string;
    links: boolean;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaAlert',
    tags: ['autodocs'],
    component: 'ha-ws-alert',
    args: {
        type: 'error',
        message: 'No data from Home Assistant yet.',
        links: false,
    },
    argTypes: {
        type: { control: 'inline-radio', options: ['error', 'warning'] },
    },
    render: (args) => html`
        <ha-ws-alert type=${args.type}>
            ${args.message}
            ${
                args.links
                    ? html`Post it in <a href="#issues">issues</a> or ask
                          <a href="#discussions">here</a>.`
                    : ''
            }
        </ha-ws-alert>
    `,
    play: async ({ canvasElement, args }) => {
        const alert = host(canvasElement, 'ha-ws-alert');
        await expect(alert).toBeVisible();
        await expect(alert).toHaveTextContent(args.message);
        await expect(alert.querySelectorAll('a')).toHaveLength(
            args.links ? 2 : 0,
        );
    },
};

export default meta;
type Story = StoryObj<Args>;

const LONG =
    'Leaving the event type empty and listening for all events may overload the WebSocket message queue. '.repeat(
        4,
    );

export const ErrorLook: Story = { name: 'Error' };

export const ErrorWithLinks: Story = {
    args: { links: true },
};

export const Warning: Story = {
    args: {
        type: 'warning',
        message: 'Beta version: config should be stable.',
    },
};

export const WarningWithLinks: Story = {
    args: { ...Warning.args, links: true },
};

export const LongText: Story = {
    args: { message: LONG.trim() },
};
