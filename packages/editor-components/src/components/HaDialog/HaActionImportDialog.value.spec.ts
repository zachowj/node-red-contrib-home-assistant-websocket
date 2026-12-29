// @vitest-environment jsdom
import './HaActionImportDialog.js';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    IMPORT_LABELS,
    importLogic,
    importSummary,
} from '../../test-helpers/action-import-dialog.js';
import type {
    ActionImportLogic,
    HaActionImportDialog,
} from './HaActionImportDialog.js';
import type { DialogButton, HaDialog } from './HaDialog.js';

// jsdom has no modal dialogs
HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
};

afterEach(() => (document.body.innerHTML = ''));

async function mount(logic: ActionImportLogic) {
    const el = document.createElement('ha-ws-action-import-dialog');
    el.labels = IMPORT_LABELS;
    el.logic = logic;
    const applied = vi.fn();
    el.addEventListener('action-import', (e) =>
        applied((e as CustomEvent<{ call: unknown }>).detail.call),
    );
    document.body.append(el);
    await el.updateComplete;
    return { el, applied };
}

const part = <T extends Element>(el: HaActionImportDialog, selector: string) =>
    el.shadowRoot!.querySelector<T>(selector)!;

const dialog = (el: HaActionImportDialog) => part<HaDialog>(el, 'ha-ws-dialog');

const buttons = (el: HaActionImportDialog) =>
    dialog(el).buttons.map((b: DialogButton) => b.label);

const message = (el: HaActionImportDialog) =>
    part(el, '[role="alert"]').textContent;

const lines = (el: HaActionImportDialog) =>
    [...el.shadowRoot!.querySelectorAll('dt')].map((dt) => [
        dt.textContent,
        dt.nextElementSibling!.textContent,
    ]);

async function press(el: HaActionImportDialog, action = 'confirm') {
    dialog(el).dispatchEvent(
        new CustomEvent('dialog-action', { detail: { action } }),
    );
    await el.updateComplete;
}

async function paste(el: HaActionImportDialog, text: string) {
    const textarea = part<HTMLTextAreaElement>(el, 'textarea');
    textarea.value = text;
    textarea.dispatchEvent(new Event('input'));
    await el.updateComplete;
}

// without RED, a key translates to itself
describe('ha-ws-action-import-dialog', () => {
    it('words why a paste is turned down, and applies nothing', async () => {
        const { el, applied } = await mount(importLogic());
        await paste(el, 'bad');
        await press(el);
        expect(message(el)).toBe('actionImport.error.invalid');
        expect(part(el, '[role="alert"]').className).toBe('error');
        expect(applied).not.toHaveBeenCalled();
    });

    it('applies at once when nothing would be replaced', async () => {
        const { el, applied } = await mount(importLogic());
        await paste(el, 'effect');
        await press(el);
        expect(applied).toHaveBeenCalledExactlyOnceWith({
            summary: importSummary({ fields: ['effect'] }),
        });
        expect(part(el, 'textarea')).toBeNull();
        expect(message(el)).toBe('actionImport.done');
        expect(buttons(el)).toEqual(['Close']);
    });

    it('asks before it replaces, and applies on the second press', async () => {
        const { el, applied } = await mount(importLogic(true));
        await paste(el, 'effect');
        await press(el);
        expect(message(el)).toBe('actionImport.replace');
        expect(buttons(el)).toEqual([
            'common.cancel',
            'actionImport.replace_button',
        ]);
        expect(lines(el)).toEqual([['actionImport.summary.fields', 'effect']]);
        expect(applied).not.toHaveBeenCalled();
        await press(el);
        expect(applied).toHaveBeenCalledOnce();
    });

    it('takes the question back once the paste is edited', async () => {
        const { el, applied } = await mount(importLogic(true));
        await paste(el, 'effect');
        await press(el);
        await paste(el, 'bad');
        expect(message(el)).toBe('');
        expect(lines(el)).toEqual([]);
        expect(buttons(el)).toEqual(['common.cancel', 'actionImport.import']);
        await press(el);
        expect(message(el)).toBe('actionImport.error.invalid');
        expect(applied).not.toHaveBeenCalled();
    });

    it('lists where each key went, leaving out empty groups', async () => {
        const summary = importSummary({
            targets: ['area_id', 'label_id'],
            data: ['a'],
            moved: ['entity_id'],
            skipped: ['alias'],
            jsonata: true,
        });
        const { el } = await mount({
            parse: () => ({ ok: true, call: { summary } }),
            replaces: () => false,
        });
        await press(el);
        expect(lines(el)).toEqual([
            ['Targets', 'area_id, label_id'],
            ['Data', 'a'],
            ['actionImport.summary.moved', 'entity_id'],
            ['actionImport.summary.skipped', 'alias'],
            ['Data', 'actionImport.summary.jsonata_kept'],
        ]);
    });

    it('starts over each time it opens', async () => {
        const { el } = await mount(importLogic());
        await paste(el, 'effect');
        await press(el);
        el.open = true;
        await el.updateComplete;
        expect(part<HTMLTextAreaElement>(el, 'textarea').value).toBe('');
        expect(message(el)).toBe('');
        expect(lines(el)).toEqual([]);
    });

    it("lists keys and words Close without the node's labels", async () => {
        const summary = importSummary({
            targets: ['area_id'],
            data: ['a'],
            jsonata: true,
        });
        const { el } = await mount({
            parse: () => ({ ok: true, call: { summary } }),
            replaces: () => false,
        });
        el.labels = undefined;
        await press(el);
        expect(lines(el)).toEqual([
            ['', 'area_id'],
            ['', 'a'],
            ['', 'actionImport.summary.jsonata_kept'],
        ]);
        expect(buttons(el)).toEqual(['']);
    });

    it('does nothing without rules to read the paste with', async () => {
        const { el, applied } = await mount(importLogic());
        el.logic = undefined;
        await paste(el, 'effect');
        await press(el);
        expect(message(el)).toBe('');
        expect(applied).not.toHaveBeenCalled();
    });

    it('drops the paste when opened again', async () => {
        const { el } = await mount(importLogic());
        await paste(el, 'bad');
        await press(el);
        await press(el, 'cancel');
        el.open = true;
        await el.updateComplete;
        expect(part<HTMLTextAreaElement>(el, 'textarea').value).toBe('');
        expect(message(el)).toBe('');
    });
});
