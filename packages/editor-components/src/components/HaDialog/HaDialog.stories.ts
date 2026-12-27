import './HaDialog.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    buttonNamed,
    host,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import type { DialogButton, HaDialog } from './HaDialog.js';

interface Args {
    heading: string;
    buttons: DialogButton[];
    onAction: (detail: { action: string }) => void;
    onClose: () => void;
}

const meta: Meta<Args> = {
    title: 'Node-RED/HaDialog',
    tags: ['autodocs'],
    component: 'ha-ws-dialog',
    args: {
        heading: 'Context storage',
        buttons: [
            { action: 'cancel', label: 'Cancel' },
            { action: 'save', label: 'Save', primary: true },
        ],
        onAction: fn(),
        onClose: fn(),
    },
    render: (args) => html`
        <button
            @click=${(e: Event) => {
                const button = e.target as HTMLElement;
                (button.nextElementSibling as HaDialog).open = true;
            }}
        >
            Open
        </button>
        <ha-ws-dialog
            .heading=${args.heading}
            .buttons=${args.buttons}
            @dialog-action=${(e: CustomEvent) => args.onAction(e.detail)}
            @dialog-close=${args.onClose}
        >
            <label>Store <input autofocus value="memory" /></label>
        </ha-ws-dialog>
    `,
};

export default meta;
type Story = StoryObj<Args>;

const buttons = (el: HaDialog) => shadowAll<HTMLButtonElement>(el, 'button');

async function openIn(canvasElement: HTMLElement): Promise<HaDialog> {
    const opener = host<HTMLButtonElement>(canvasElement, 'button');
    opener.focus();
    opener.click();
    const el = host<HaDialog>(canvasElement, 'ha-ws-dialog');
    await waitFor(() =>
        expect(shadow<HTMLDialogElement>(el, 'dialog').open).toBe(true),
    );
    return el;
}

export const Default: Story = {
    play: async ({ canvasElement, userEvent, args }) => {
        const el = await openIn(canvasElement);
        await expect(document.activeElement).toBe(
            host(canvasElement, 'ha-ws-dialog input'),
        );
        await userEvent.click(buttonNamed(buttons(el), 'Save'));
        await expect(args.onAction).toHaveBeenLastCalledWith({
            action: 'save',
        });
        await expect(el.open).toBe(true);

        el.open = false;
        await waitFor(() => expect(args.onClose).toHaveBeenCalledOnce());
        await expect(document.activeElement).toBe(
            host(canvasElement, 'button'),
        );
    },
};

export const FocusOnAButton: Story = {
    args: {
        buttons: [
            {
                action: 'update',
                label: 'Update',
                primary: true,
                initialFocus: true,
            },
            { action: 'cancel', label: 'Cancel' },
        ],
    },
    play: async ({ canvasElement }) => {
        const el = await openIn(canvasElement);
        await expect(el.shadowRoot!.activeElement).toBe(
            buttonNamed(buttons(el), 'Update'),
        );
    },
};

export const DisabledButton: Story = {
    args: {
        buttons: [
            { action: 'cancel', label: 'Cancel' },
            { action: 'save', label: 'Save', primary: true, disabled: true },
        ],
    },
    play: async ({ canvasElement, args }) => {
        const el = await openIn(canvasElement);
        const save = buttonNamed(buttons(el), 'Save');
        await expect(save).toBeDisabled();
        save.click();
        await expect(args.onAction).not.toHaveBeenCalled();
    },
};
