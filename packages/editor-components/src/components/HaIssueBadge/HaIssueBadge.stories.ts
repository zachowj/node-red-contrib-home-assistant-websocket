import './HaIssueBadge.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { host, shadow } from '../../test-helpers/play.js';

interface Args {
    count: number;
    label: string;
    onOpen: () => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaIssueBadge',
    tags: ['autodocs'],
    component: 'ha-ws-issue-badge',
    args: { label: 'Home Assistant nodes with issues', onOpen: fn() },
    render: (args) => html`
        <ha-ws-issue-badge
            .count=${args.count}
            label=${args.label}
            @issues-open=${() => args.onOpen()}
        ></ha-ws-issue-badge>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const Issues: Story = {
    args: { count: 2 },
    play: async ({ canvasElement, userEvent, args }) => {
        const button = shadow(
            host(canvasElement, 'ha-ws-issue-badge'),
            'button',
        );
        await expect(button.textContent!.trim()).toBe('2');
        await userEvent.click(button);
        await expect(args.onOpen).toHaveBeenCalledOnce();
    },
};

export const ManyIssues: Story = {
    args: { count: 128 },
};

/** Nothing shows */
export const NoIssues: Story = {
    args: { count: 0 },
    play: async ({ canvasElement }) => {
        await expect(
            host(canvasElement, 'ha-ws-issue-badge'),
        ).not.toBeVisible();
    },
};
