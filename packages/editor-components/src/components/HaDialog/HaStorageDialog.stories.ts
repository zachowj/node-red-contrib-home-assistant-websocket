import './HaStorageDialog.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    buttonNamed,
    host,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import {
    contextStores,
    STORAGE_LABELS,
} from '../../test-helpers/storage-dialog.js';
import type { ContextStores } from '../../utils/context-stores.js';
import type { HaStorageDialog, StoreChoice } from './HaStorageDialog.js';

interface Args {
    stores?: ContextStores;
    status: string;
    saving: boolean;
    onSave: (detail: StoreChoice) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/HaStorageDialog',
    tags: ['autodocs'],
    component: 'ha-ws-storage-dialog',
    args: {
        stores: contextStores(),
        status: '',
        saving: false,
        onSave: fn(),
    },
    render: (args) => html`
        <button
            @click=${(e: Event) => {
                const button = e.target as HTMLElement;
                (button.nextElementSibling as HaStorageDialog).open = true;
            }}
        >
            Open
        </button>
        <ha-ws-storage-dialog
            heading="Context storage"
            docs-url="https://nodered.org/docs/user-guide/context"
            .labels=${STORAGE_LABELS}
            .stores=${args.stores}
            .status=${args.status}
            .saving=${args.saving}
            @save-store=${(e: CustomEvent) => args.onSave(e.detail)}
        ></ha-ws-storage-dialog>
    `,
};

export default meta;
type Story = StoryObj<Args>;

async function openIn(canvasElement: HTMLElement) {
    host<HTMLButtonElement>(canvasElement, 'button').click();
    const el = host<HaStorageDialog>(canvasElement, 'ha-ws-storage-dialog');
    const dialog = shadow(el, 'ha-ws-dialog');
    await waitFor(() =>
        expect(shadow<HTMLDialogElement>(dialog, 'dialog').open).toBe(true),
    );
    return { el, dialog };
}

export const Default: Story = {
    play: async ({ canvasElement, userEvent, args }) => {
        const { el, dialog } = await openIn(canvasElement);
        await userEvent.selectOptions(shadow(el, 'select'), 'file');
        const buttons = shadowAll<HTMLButtonElement>(dialog, 'button');
        await userEvent.click(buttonNamed(buttons, 'Save'));
        await expect(args.onSave).toHaveBeenLastCalledWith({
            store: 'file',
            persistentAcknowledged: false,
        });
        await userEvent.click(buttonNamed(buttons, 'Cancel'));
        await waitFor(() => expect(el.open).toBe(false));
    },
};

export const CustomStore: Story = {
    args: {
        stores: contextStores({
            selectedStore: 'redis',
            acknowledgedStores: ['redis'],
        }),
    },
    play: async ({ canvasElement, userEvent, args }) => {
        const { el, dialog } = await openIn(canvasElement);
        const checkbox = shadow<HTMLInputElement>(el, 'input');
        await expect(checkbox).toBeVisible();
        await expect(checkbox).toBeChecked();
        await userEvent.click(checkbox);
        const buttons = shadowAll<HTMLButtonElement>(dialog, 'button');
        await userEvent.click(buttonNamed(buttons, 'Save'));
        await expect(args.onSave).toHaveBeenLastCalledWith({
            store: 'redis',
            persistentAcknowledged: false,
        });
    },
};

export const UnavailableStore: Story = {
    args: {
        stores: contextStores({ selectedStore: 'gone' }),
        status: 'Storage could not be initialized.',
    },
    play: async ({ canvasElement }) => {
        const { el } = await openIn(canvasElement);
        const [option] = shadow<HTMLSelectElement>(
            el,
            'select',
        ).selectedOptions;
        await expect(option.textContent!.trim()).toBe('gone (unavailable)');
        await expect(option).toBeDisabled();
        await expect(shadow(el, '[role="status"]')).toHaveTextContent(
            'Storage could not be initialized.',
        );
    },
};
