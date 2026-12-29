import './HaActionImportDialog.js';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
    IMPORT_LABELS,
    importLogic,
} from '../../test-helpers/action-import-dialog.js';
import { openDialog } from '../../utils/open-dialog.js';
import type { HaActionImportDialog } from './HaActionImportDialog.js';
import type { HaDialog } from './HaDialog.js';

afterEach(() => (document.body.innerHTML = ''));

const inner = (el: HaActionImportDialog) =>
    el.shadowRoot!.querySelector<HaDialog>('ha-ws-dialog')!;

const textarea = (el: HaActionImportDialog) =>
    el.shadowRoot!.querySelector('textarea');

/** The element with the focus, through the shadow roots */
function focused(): Element | null {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement) {
        element = element.shadowRoot.activeElement;
    }
    return element;
}

async function open(replaces = false) {
    const opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    const el = document.createElement('ha-ws-action-import-dialog');
    el.labels = IMPORT_LABELS;
    el.logic = importLogic(replaces);
    openDialog(el);
    await vi.waitFor(() => expect(focused()).toBe(textarea(el)));
    return { el, opener };
}

describe('ha-ws-action-import-dialog', () => {
    it('opens on the text, and Escape closes and removes it', async () => {
        const { el, opener } = await open();
        await userEvent.keyboard('{Escape}');
        await vi.waitFor(() => expect(el.isConnected).toBe(false));
        expect(focused()).toBe(opener);
    });

    it('lets no key from the dialog reach the page', async () => {
        const { el } = await open();
        const pressed = vi.fn();
        window.addEventListener('keydown', pressed);
        await userEvent.keyboard('a{Enter}b');
        window.removeEventListener('keydown', pressed);
        expect(textarea(el)!.value).toBe('a\nb');
        expect(pressed).not.toHaveBeenCalled();
    });

    it('keeps the focus on the button through asking and importing', async () => {
        const { el, opener } = await open(true);
        await userEvent.keyboard('effect');
        // past Cancel
        await userEvent.tab();
        await userEvent.tab();
        const confirm = focused();
        expect(confirm?.textContent?.trim()).toBe('Import');

        await userEvent.keyboard('{Enter}');
        await vi.waitFor(() =>
            expect(confirm?.textContent?.trim()).toBe('Replace'),
        );
        expect(focused()).toBe(confirm);

        await userEvent.keyboard('{Enter}');
        await vi.waitFor(() => expect(textarea(el)).toBeNull());
        expect(focused()).toBe(confirm);

        await userEvent.keyboard('{Enter}');
        await vi.waitFor(() => expect(el.isConnected).toBe(false));
        expect(focused()).toBe(opener);
    });

    it('is as wide as the pasted steps need', async () => {
        const { el } = await open();
        const dialog = inner(el).shadowRoot!.querySelector('dialog')!;
        expect(dialog.getBoundingClientRect().width).toBe(
            Math.min(612, window.innerWidth - 32),
        );
    });
});
