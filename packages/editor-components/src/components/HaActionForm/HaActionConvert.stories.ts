import './HaActionConvert.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host, shadow } from '../../test-helpers/play.js';
import type { ActionConvertStop, HaActionConvert } from './HaActionConvert.js';

interface Args {
    disabled: boolean;
    reason?: ActionConvertStop;
    onConvert: () => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaActionConvert',
    tags: ['autodocs'],
    component: 'ha-ws-action-convert',
    args: { disabled: false, onConvert: fn() },
    render: (args) =>
        html`<ha-ws-action-convert
            ?disabled=${args.disabled}
            .reason=${args.reason}
            @action-convert=${() => args.onConvert()}
        ></ha-ws-action-convert>`,
};

export default meta;
type Story = StoryObj<Args>;

const button = (canvasElement: HTMLElement) =>
    shadow<HTMLButtonElement>(
        host<HaActionConvert>(canvasElement, 'ha-ws-action-convert'),
        'button',
    );

export const Ready: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        await waitFor(() => expect(button(canvasElement)).toBeEnabled());
        await userEvent.click(button(canvasElement));
        await expect(args.onConvert).toHaveBeenCalled();
    },
};

export const Stopped: Story = {
    args: { disabled: true, reason: 'nothing' },
    play: async ({ canvasElement }) => {
        await waitFor(() => expect(button(canvasElement)).toBeDisabled());
    },
};
