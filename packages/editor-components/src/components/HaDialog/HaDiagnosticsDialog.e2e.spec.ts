import './HaDiagnosticsDialog.js';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { HaDialog } from './HaDialog.js';

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount() {
    const el = document.createElement('ha-ws-diagnostics-dialog');
    el.heading = 'Environment data';
    el.text = 'Fetching data...';
    el.copyLabel = 'Copy';
    el.closeLabel = 'Close';
    el.open = true;
    const onCopy = vi.fn();
    const onClose = vi.fn();
    el.addEventListener('copy-text', (e) => onCopy((e as CustomEvent).detail));
    el.addEventListener('dialog-close', onClose);
    document.body.append(el);
    await el.updateComplete;
    const dialog = el.shadowRoot!.querySelector<HaDialog>('ha-ws-dialog')!;
    await dialog.updateComplete;
    const textarea = el.shadowRoot!.querySelector('textarea')!;
    const press = async (label: string) =>
        userEvent.click(
            [...dialog.shadowRoot!.querySelectorAll('button')].find(
                (b) => b.textContent!.trim() === label,
            )!,
        );
    return { el, dialog, textarea, press, onCopy, onClose };
}

describe('ha-ws-diagnostics-dialog', () => {
    it('shows its text, focused, and follows it', async () => {
        const { el, textarea } = await mount();
        expect(textarea.value).toBe('Fetching data...');
        expect(el.shadowRoot!.activeElement).toBe(textarea);
        el.text = 'Version: 1';
        await el.updateComplete;
        expect(textarea.value).toBe('Version: 1');
        expect(textarea.selectionStart).toBe(0);
    });

    it('gives the text as it stands to copy, and stays open', async () => {
        const { el, textarea, press, onCopy } = await mount();
        await userEvent.fill(textarea, 'Version: 1 (edited)');
        await press('Copy');
        expect(onCopy.mock.calls).toEqual([[{ text: 'Version: 1 (edited)' }]]);
        expect(el.open).toBe(true);
    });

    it('shows an error above the text, which stays', async () => {
        const { el } = await mount();
        const alert = () => el.shadowRoot!.querySelector('ha-ws-alert');
        expect(alert()).toBeNull();

        el.error = 'Unable to copy';
        await el.updateComplete;

        expect(alert()!.textContent!.trim()).toBe('Unable to copy');
        expect(alert()!.getAttribute('role')).toBe('alert');
        expect(el.shadowRoot!.querySelector('textarea')).not.toBeNull();
    });

    it('lists its notes', async () => {
        const { el } = await mount();
        expect(el.shadowRoot!.querySelector('ul')).toBeNull();

        el.notes = ['Wires are not copied.', 'Debug is <gone>.'];
        await el.updateComplete;

        expect(
            [...el.shadowRoot!.querySelectorAll('li')].map(
                (li) => li.textContent,
            ),
        ).toEqual(el.notes);
    });

    it.each([
        ['Close', (press: (l: string) => Promise<void>) => press('Close')],
        ['Escape', () => userEvent.keyboard('{Escape}')],
    ])('closes with %s', async (_, close) => {
        const { el, dialog, press, onClose } = await mount();
        await close(press);
        await expect.poll(() => onClose.mock.calls.length).toBe(1);
        expect(el.open).toBe(false);
        expect(dialog.open).toBe(false);
    });
});
