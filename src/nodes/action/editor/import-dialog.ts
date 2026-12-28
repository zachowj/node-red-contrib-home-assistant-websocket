import '@ha-websocket/editor-components/components/HaDialog/HaDialog';

import type { DialogButton } from '@ha-websocket/editor-components/components/HaDialog/HaDialog';

import { openDialog } from '../../../editor/dialog';
import { i18n, i18nPlain } from '../../../editor/i18n';
import {
    type CurrentValues,
    hasExistingValues,
    type ImportedCall,
    type ImportError,
    type ImportSummary,
    parseActionCall,
} from './import-action';

export interface ImportDialogOptions {
    /** What the node holds now, to confirm before replacing it. */
    current: () => CurrentValues;
    schemaFor: Parameters<typeof parseActionCall>[1];
    /** True when the node's data is JSONata that holds an expression. */
    hasJsonata: () => boolean;
    /** Puts the imported values on the node's form. */
    apply: (call: ImportedCall) => void;
}

const element = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<HTMLElementTagNameMap[K]> = {},
    ...children: (Node | string)[]
): HTMLElementTagNameMap[K] => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children);
    return el;
};

/** The heading of each group in the summary */
const SUMMARY_LABELS = {
    targets: 'home-assistant.common.targets',
    fields: 'ha-action.import.summary.fields',
    data: 'home-assistant.common.data',
    moved: 'ha-action.import.summary.moved',
    skipped: 'ha-action.import.summary.skipped',
};

/** The summary as lines of `where: keys`, with none for an empty group. */
export function summaryLines(summary: ImportSummary): [string, string][] {
    const groups: [keyof typeof SUMMARY_LABELS, string[]][] = [
        ['targets', summary.targets],
        ['fields', summary.fields],
        ['data', summary.data],
        ['moved', summary.moved],
        ['skipped', summary.skipped],
    ];
    const lines = groups
        .filter(([, keys]) => keys.length > 0)
        .map(([group, keys]): [string, string] => [
            i18n(SUMMARY_LABELS[group]),
            keys.join(', '),
        ]);
    if (summary.jsonata) {
        lines.push([
            i18n('home-assistant.common.data'),
            i18n('ha-action.import.summary.jsonata_kept'),
        ]);
    }
    return lines;
}

const errorText = (error: ImportError) =>
    i18n(`ha-action.import.error.${error}`);

/**
 * Opens the dialog that takes one action step pasted from Home Assistant and
 * fills the node from it. The text is read only from what the user pastes.
 */
export function openImportDialog(options: ImportDialogOptions): void {
    const dialog = element('ha-ws-dialog', {
        // Node-RED styles the text and the fields in its own dialogs by this
        className: 'ha-action-import red-ui-editor-dialog',
        heading: i18n('ha-action.import.title'),
    });
    const text = element('textarea', {
        rows: 12,
        autofocus: true,
        spellcheck: false,
        placeholder: i18nPlain('ha-action.import.placeholder'),
    });
    const message = element('p', { className: 'ha-action-import-message' });
    message.setAttribute('role', 'alert');
    const summary = element('dl', { className: 'ha-action-import-summary' });
    dialog.append(
        element('p', {}, i18n('ha-action.import.help')),
        text,
        message,
        summary,
    );

    const cancel: DialogButton = {
        action: 'cancel',
        label: i18n('editor-components.common.cancel'),
    };
    const setConfirm = (key: string, before: DialogButton[] = [cancel]) => {
        dialog.buttons = [
            ...before,
            {
                action: 'confirm',
                label: i18n(key),
                primary: true,
            },
        ];
    };
    setConfirm('ha-action.import.import');

    let pending: ImportedCall | undefined;
    let finished = false;
    const showSummary = (call: ImportedCall) => {
        summary.replaceChildren(
            ...summaryLines(call.summary).flatMap(([label, keys]) => [
                element('dt', {}, label),
                element('dd', {}, keys),
            ]),
        );
    };
    const applyAndFinish = (call: ImportedCall) => {
        options.apply(call);
        text.remove();
        message.textContent = i18n('ha-action.import.done');
        message.className = 'ha-action-import-message';
        showSummary(call);
        setConfirm('home-assistant.common.close', []);
        pending = undefined;
        finished = true;
    };
    text.addEventListener('input', () => {
        pending = undefined;
        message.textContent = '';
        summary.replaceChildren();
        setConfirm('ha-action.import.import');
    });
    dialog.addEventListener('dialog-action', (event) => {
        const { action } = (event as CustomEvent<{ action: string }>).detail;
        if (action === 'cancel' || finished) {
            dialog.open = false;
            return;
        }
        if (pending) return applyAndFinish(pending);
        const result = parseActionCall(text.value, options.schemaFor, {
            jsonata: options.hasJsonata(),
        });
        if (!result.ok) {
            message.className = 'ha-action-import-message error';
            message.textContent = errorText(result.error);
            summary.replaceChildren();
            return;
        }
        if (hasExistingValues(options.current())) {
            // asks first, with what would come in
            pending = result.call;
            message.className = 'ha-action-import-message warning';
            message.textContent = i18n('ha-action.import.replace');
            showSummary(result.call);
            setConfirm('ha-action.import.replace_button');
            return;
        }
        applyAndFinish(result.call);
    });

    openDialog(dialog);
}
