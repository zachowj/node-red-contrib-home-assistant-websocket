import './HaDiagnosticsDialog.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    buttonNamed,
    host,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import type { HaDiagnosticsDialog } from './HaDiagnosticsDialog.js';

interface Args {
    error?: string;
    notes?: string[];
    text: string;
    onCopy: (detail: { text: string }) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaDiagnosticsDialog',
    tags: ['autodocs'],
    component: 'ha-ws-diagnostics-dialog',
    args: {
        text: 'Version: 1.0.0\n\nHome Assistant version: 2026.12.1\nNode-RED version: 5.0.12',
        onCopy: fn(),
    },
    render: (args) => html`
        <button
            @click=${(e: Event) => {
                const button = e.target as HTMLElement;
                (button.nextElementSibling as HaDiagnosticsDialog).open = true;
            }}
        >
            Open
        </button>
        <ha-ws-diagnostics-dialog
            heading="Environment data"
            copy-label="Copy to clipboard"
            close-label="Close"
            .error=${args.error ?? ''}
            .notes=${args.notes ?? []}
            .text=${args.text}
            @copy-text=${(e: CustomEvent) => args.onCopy(e.detail)}
        ></ha-ws-diagnostics-dialog>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {
    play: async ({ canvasElement, userEvent, args }) => {
        host<HTMLButtonElement>(canvasElement, 'button').click();
        const el = host<HaDiagnosticsDialog>(
            canvasElement,
            'ha-ws-diagnostics-dialog',
        );
        const dialog = shadow(el, 'ha-ws-dialog');
        await waitFor(() =>
            expect(shadow<HTMLDialogElement>(dialog, 'dialog').open).toBe(true),
        );
        const buttons = shadowAll<HTMLButtonElement>(dialog, 'button');
        await userEvent.click(buttonNamed(buttons, 'Copy to clipboard'));
        await expect(args.onCopy).toHaveBeenLastCalledWith({ text: args.text });
        await userEvent.click(buttonNamed(buttons, 'Close'));
        await waitFor(() => expect(el.open).toBe(false));
    },
};

export const CopyFailed: Story = {
    args: { error: 'Unable to copy. Select the text and copy it yourself.' },
    play: async ({ canvasElement, args }) => {
        host<HTMLButtonElement>(canvasElement, 'button').click();
        const el = host<HaDiagnosticsDialog>(
            canvasElement,
            'ha-ws-diagnostics-dialog',
        );
        await el.updateComplete;
        await expect(shadow(el, 'ha-ws-alert')).toHaveTextContent(args.error!);
    },
};

export const Notes: Story = {
    args: {
        notes: ['Wires are not copied.', 'Custom outputs are not copied.'],
    },
    play: async ({ canvasElement, args }) => {
        host<HTMLButtonElement>(canvasElement, 'button').click();
        const el = host<HaDiagnosticsDialog>(
            canvasElement,
            'ha-ws-diagnostics-dialog',
        );
        await el.updateComplete;
        await expect(shadowAll(el, 'li')).toHaveLength(args.notes!.length);
    },
};
