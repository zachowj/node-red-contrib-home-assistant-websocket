import './HaStorageDialog.js';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
    contextStores,
    STORAGE_LABELS,
} from '../../test-helpers/storage-dialog.js';
import type { ContextStores } from '../../utils/context-stores.js';
import type { HaDialog } from './HaDialog.js';

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(stores?: ContextStores) {
    const el = document.createElement('ha-ws-storage-dialog');
    el.heading = 'Context storage';
    el.labels = STORAGE_LABELS;
    el.docsUrl = 'https://example.com/docs';
    el.stores = stores;
    el.open = true;
    const onSave = vi.fn();
    el.addEventListener('save-store', (e) => onSave((e as CustomEvent).detail));
    document.body.append(el);
    await el.updateComplete;
    const root = el.shadowRoot!;
    const dialog = root.querySelector<HaDialog>('ha-ws-dialog')!;
    await dialog.updateComplete;
    const button = (label: string) =>
        [...dialog.shadowRoot!.querySelectorAll('button')].find(
            (b) => b.textContent!.trim() === label,
        )!;
    return {
        el,
        select: root.querySelector('select')!,
        checkbox: root.querySelector<HTMLInputElement>('[type=checkbox]')!,
        warning: () => root.querySelector('.warning')!.textContent!.trim(),
        status: () => root.querySelector('[role=status]')!.textContent!.trim(),
        button,
        press: async (label: string) => userEvent.click(button(label)),
        onSave,
    };
}

const optionsOf = (select: HTMLSelectElement) =>
    [...select.options].map((o) => o.textContent!.trim());

describe('ha-ws-storage-dialog', () => {
    it('waits for the stores, then shows the one in use', async () => {
        const { el, select, checkbox, warning, button } = await mount();
        expect(select.disabled).toBe(true);
        expect(warning()).toBe(STORAGE_LABELS.generalWarning);
        expect(checkbox.checkVisibility()).toBe(false);
        expect(button('Save').disabled).toBe(true);

        el.stores = contextStores({ selectedStore: 'file' });
        await el.updateComplete;
        expect(select.disabled).toBe(false);
        expect(optionsOf(select)).toEqual([
            'memory (default)',
            'file',
            'redis',
        ]);
        expect(select.value).toBe('file');
        expect(warning()).toBe(STORAGE_LABELS.persistentWarning);
        expect(button('Save').disabled).toBe(false);
    });

    it('goes back to waiting when the stores and labels are taken away', async () => {
        const { el, select, warning } = await mount(contextStores());
        el.stores = undefined;
        el.labels = undefined;
        await el.updateComplete;
        expect(select.disabled).toBe(true);
        expect(optionsOf(select)).toEqual([]);
        expect(warning()).toBe('');
    });

    it('follows the chosen store with its warning and checkbox', async () => {
        const { select, checkbox, warning } = await mount(
            contextStores({ acknowledgedStores: ['redis'] }),
        );
        expect(warning()).toBe(STORAGE_LABELS.resetsWarning);
        expect(checkbox.checkVisibility()).toBe(false);

        await userEvent.selectOptions(select, 'redis');
        expect(checkbox.checkVisibility()).toBe(true);
        expect(checkbox.checked).toBe(true);
        expect(warning()).toBe(STORAGE_LABELS.persistentWarning);

        await userEvent.click(checkbox);
        expect(warning()).toBe(STORAGE_LABELS.resetsWarning);

        // Another store and back starts over
        await userEvent.selectOptions(select, 'memory');
        await userEvent.selectOptions(select, 'redis');
        expect(checkbox.checked).toBe(true);
    });

    it('shows a store that is gone, which cannot be saved', async () => {
        const { select, checkbox, button } = await mount(
            contextStores({ selectedStore: 'gone' }),
        );
        expect(optionsOf(select)[0]).toBe('gone (unavailable)');
        expect(select.options[0].disabled).toBe(true);
        expect(select.value).toBe('gone');
        expect(checkbox.checkVisibility()).toBe(false);
        expect(button('Save').disabled).toBe(true);

        await userEvent.selectOptions(select, 'redis');
        expect(checkbox.checkVisibility()).toBe(true);
        expect(button('Save').disabled).toBe(false);
    });

    it('asks to save the choice, and stays open', async () => {
        const { el, select, checkbox, press, onSave } =
            await mount(contextStores());
        await userEvent.selectOptions(select, 'redis');
        await userEvent.click(checkbox);
        await press('Save');
        expect(onSave.mock.calls).toEqual([
            [{ store: 'redis', persistentAcknowledged: true }],
        ]);
        expect(el.open).toBe(true);
    });

    it('asks to save a confirmation for the store in use', async () => {
        const { checkbox, press, onSave } = await mount(
            contextStores({ selectedStore: 'redis' }),
        );
        await userEvent.click(checkbox);
        await press('Save');
        expect(onSave.mock.calls).toEqual([
            [{ store: 'redis', persistentAcknowledged: true }],
        ]);
    });

    it('closes when there is nothing to save', async () => {
        const { el, press, onSave } = await mount(contextStores());
        await press('Save');
        expect(onSave).not.toHaveBeenCalled();
        expect(el.open).toBe(false);
    });

    it('takes no second save while saving, and keeps the choice after', async () => {
        const { el, select, status, press, onSave } =
            await mount(contextStores());
        await userEvent.selectOptions(select, 'file');
        el.saving = true;
        await el.updateComplete;
        expect(select.disabled).toBe(true);
        await press('Save');
        expect(onSave).not.toHaveBeenCalled();

        el.saving = false;
        el.status = 'Unable to save.';
        await el.updateComplete;
        expect(select.disabled).toBe(false);
        expect(select.value).toBe('file');
        expect(status()).toBe('Unable to save.');
    });

    it.each([
        ['Cancel', (press: (l: string) => Promise<void>) => press('Cancel')],
        ['Escape', () => userEvent.keyboard('{Escape}')],
    ])('closes with %s', async (_, close) => {
        const { el, press, onSave } = await mount(contextStores());
        await close(press);
        await expect.poll(() => el.open).toBe(false);
        expect(onSave).not.toHaveBeenCalled();
    });

    it('closes with Escape when the focused checkbox went away', async () => {
        const { el, checkbox } = await mount(
            contextStores({ selectedStore: 'redis' }),
        );
        checkbox.focus();
        el.stores = contextStores();
        await el.updateComplete;
        expect(checkbox.checkVisibility()).toBe(false);
        await userEvent.keyboard('{Escape}');
        await expect.poll(() => el.open).toBe(false);
    });
});
