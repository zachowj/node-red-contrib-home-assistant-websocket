/** The dialog with text for the user to copy. */
import '@ha-websocket/editor-components/components/HaDialog/HaDiagnosticsDialog';

import clipboard from '@ha-websocket/editor-components/clipboard';
import type { HaDiagnosticsDialog } from '@ha-websocket/editor-components/components/HaDialog/HaDiagnosticsDialog';
import { openDialog } from '@ha-websocket/editor-components/open-dialog';
import { EditorRED } from 'node-red';

import { i18n } from './i18n';

declare const RED: EditorRED;

export function openCopyDialog({
    heading,
    text,
    notes = [],
    copyLabel,
    copied,
    copyFailed,
}: {
    heading: string;
    text: string;
    notes?: string[];
    copyLabel: string;
    copied: string;
    copyFailed: string;
}): HaDiagnosticsDialog {
    const dialog = document.createElement('ha-ws-diagnostics-dialog');
    Object.assign(dialog, { heading, text, notes, copyLabel });
    dialog.closeLabel = i18n('home-assistant.common.close');
    dialog.addEventListener('copy-text', async (event) => {
        const { detail } = event as CustomEvent<{ text: string }>;
        if (!(await clipboard(detail.text))) {
            // in the dialog, which covers notifications and has the text
            dialog.error = copyFailed;
            return;
        }
        RED.notify(copied);
        dialog.open = false;
    });
    openDialog(dialog);
    return dialog;
}
