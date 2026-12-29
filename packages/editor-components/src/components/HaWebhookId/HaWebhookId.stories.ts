import './HaWebhookId.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host, shadow } from '../../test-helpers/play.js';

interface Args {
    value: string;
    onValueChanged?: (detail: { value: unknown }) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaWebhookId',
    tags: ['autodocs'],
    component: 'ha-ws-webhook-id',
    args: { value: 'abcdefghijklmnopqrstuvwxyz012345', onValueChanged: fn() },
    render: (args) => html`
        <ha-ws-webhook-id
            label="ID"
            .value=${args.value}
            @value-changed=${(e: CustomEvent) =>
                args.onValueChanged?.(e.detail)}
        ></ha-ws-webhook-id>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const Regenerate: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = host(canvasElement, 'ha-ws-webhook-id');
        const input = shadow<HTMLInputElement>(el, 'input');
        await userEvent.click(shadow(el, '#refresh'));

        await waitFor(() => expect(input.value).not.toBe(args.value));
        await expect(args.onValueChanged).toHaveBeenLastCalledWith({
            value: input.value,
        });
    },
};

export const Empty: Story = {
    args: { value: '' },
};
