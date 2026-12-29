import '@ha-websocket/editor-components/components/HaDialog/HaDiagnosticsDialog';

import clipboard from '@ha-websocket/editor-components/clipboard';
import { openDialog } from '@ha-websocket/editor-components/open-dialog';
import { EditorRED } from 'node-red';

import { i18n } from '../i18n';
import { adminGetText } from '../node-red/requests';

declare const RED: EditorRED;

const text = (key: string) => i18n(`home-assistant.sidebar.diagnostics.${key}`);

function openDiagnostics() {
    const dialog = document.createElement('ha-ws-diagnostics-dialog');
    dialog.heading = text('environment_data');
    dialog.text = text('fetching_data');
    dialog.copyLabel = text('copy');
    dialog.closeLabel = i18n('home-assistant.common.close');
    dialog.addEventListener('copy-text', async (event) => {
        const { detail } = event as CustomEvent<{ text: string }>;
        if (!(await clipboard(detail.text))) {
            // in the dialog, which covers notifications and has the text
            dialog.error = text('copy_failed');
            return;
        }
        RED.notify(text('copied'));
        dialog.open = false;
    });
    openDialog(dialog);

    adminGetText('homeassistant/diagnostics').then(
        (data) => (dialog.text = data),
        () => (dialog.text = text('failed_fetch')),
    );
}

export function setupDiagnosticButton() {
    document
        .getElementById('home-assistant-diagnostics-button')
        ?.addEventListener('click', (event) => {
            event.preventDefault();
            openDiagnostics();
        });
}
