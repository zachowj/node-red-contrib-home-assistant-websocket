import './HaActionImportDialog.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    IMPORT_LABELS,
    importLogic,
} from '../../test-helpers/action-import-dialog.js';
import {
    buttonNamed,
    host,
    retype,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import type { HaActionImportDialog } from './HaActionImportDialog.js';

interface Args {
    replaces: boolean;
    onImport: (detail: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaActionImportDialog',
    tags: ['autodocs'],
    component: 'ha-ws-action-import-dialog',
    args: { replaces: false, onImport: fn() },
    render: (args) => html`
        <button
            @click=${(e: Event) => {
                const button = e.target as HTMLElement;
                (button.nextElementSibling as HaActionImportDialog).open = true;
            }}
        >
            Open
        </button>
        <ha-ws-action-import-dialog
            .labels=${IMPORT_LABELS}
            .logic=${importLogic(args.replaces)}
            @action-import=${(e: CustomEvent) => args.onImport(e.detail)}
        ></ha-ws-action-import-dialog>
    `,
};

export default meta;
type Story = StoryObj<Args>;

async function openIn(canvasElement: HTMLElement) {
    host<HTMLButtonElement>(canvasElement, 'button').click();
    const el = host<HaActionImportDialog>(
        canvasElement,
        'ha-ws-action-import-dialog',
    );
    const dialog = shadow(el, 'ha-ws-dialog');
    await waitFor(() =>
        expect(shadow<HTMLDialogElement>(dialog, 'dialog').open).toBe(true),
    );
    const press = async (
        userEvent: { click: (el: Element) => Promise<void> },
        name: string,
    ) =>
        userEvent.click(
            buttonNamed(shadowAll<HTMLButtonElement>(dialog, 'button'), name),
        );
    return { el, press };
}

export const Imported: Story = {
    play: async ({ canvasElement, userEvent, args }) => {
        const { el, press } = await openIn(canvasElement);
        await retype(userEvent, shadow(el, 'textarea'), 'brightness');
        await press(userEvent, 'Import');
        await expect(args.onImport).toHaveBeenCalledOnce();
        await expect(shadow(el, 'dd')).toHaveTextContent('brightness');
        await press(userEvent, 'Close');
        await waitFor(() => expect(el.open).toBe(false));
    },
};

export const AsksToReplace: Story = {
    args: { replaces: true },
    play: async ({ canvasElement, userEvent, args }) => {
        const { el, press } = await openIn(canvasElement);
        await retype(userEvent, shadow(el, 'textarea'), 'brightness');
        await press(userEvent, 'Import');
        await expect(shadow(el, '[role="alert"]')).toHaveTextContent(
            'Replace them?',
        );
        await expect(args.onImport).not.toHaveBeenCalled();
        await press(userEvent, 'Replace');
        await expect(args.onImport).toHaveBeenCalledOnce();
    },
};

export const Refused: Story = {
    play: async ({ canvasElement, userEvent, args }) => {
        const { el, press } = await openIn(canvasElement);
        await retype(userEvent, shadow(el, 'textarea'), 'bad');
        await press(userEvent, 'Import');
        await expect(shadow(el, '[role="alert"]')).toHaveTextContent(
            'neither valid YAML nor valid JSON',
        );
        await expect(args.onImport).not.toHaveBeenCalled();
    },
};
