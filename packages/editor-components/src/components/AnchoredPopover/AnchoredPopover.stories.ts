import './AnchoredPopover.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host } from '../../test-helpers/play.js';
import type { AnchoredPopover } from './AnchoredPopover.js';

const meta: Meta = {
    title: 'Extended Components/AnchoredPopover',
    component: 'ha-ws-anchored-popover',
    args: { onClose: fn() },
    render: (args) => {
        const toggle = (e: Event) => {
            const button = e.currentTarget as HTMLElement;
            const popover = button.nextElementSibling as AnchoredPopover;
            popover.anchor = button;
            popover.open = !popover.open;
        };

        return html`<div
            style="height: 200px; overflow: auto; border: 1px solid #ccc"
        >
            <div style="height: 60px"></div>
            <button type="button" style="width: 240px" @click=${toggle}>
                Toggle popover
            </button>
            <ha-ws-anchored-popover @popover-close=${() => args.onClose()}>
                <div style="padding: 8px">Popover content</div>
            </ha-ws-anchored-popover>
            <div style="height: 400px">Scroll to close the popover</div>
        </div>`;
    },
};

export default meta;

export const Closed: StoryObj = {};

export const OpenAndEscape: StoryObj = {
    play: async ({ args, canvasElement, userEvent }) => {
        const popover = host<AnchoredPopover>(
            canvasElement,
            'ha-ws-anchored-popover',
        );
        await userEvent.click(canvasElement.querySelector('button')!);
        await waitFor(() =>
            expect(popover.matches(':popover-open')).toBe(true),
        );

        await userEvent.keyboard('{Escape}');
        await waitFor(() =>
            expect(popover.matches(':popover-open')).toBe(false),
        );
        await expect(args.onClose).toHaveBeenCalledOnce();
    },
};

export const OutsidePress: StoryObj = {
    play: async ({ args, canvasElement, userEvent }) => {
        const popover = host<AnchoredPopover>(
            canvasElement,
            'ha-ws-anchored-popover',
        );
        await userEvent.click(canvasElement.querySelector('button')!);
        await waitFor(() =>
            expect(popover.matches(':popover-open')).toBe(true),
        );

        await userEvent.click(canvasElement.ownerDocument.body);
        await waitFor(() =>
            expect(popover.matches(':popover-open')).toBe(false),
        );
        await expect(args.onClose).toHaveBeenCalledOnce();
    },
};
