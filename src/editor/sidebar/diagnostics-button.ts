import { openCopyDialog } from '../copy-dialog';
import { i18n } from '../i18n';
import { adminGetText } from '../node-red/requests';

const text = (key: string) => i18n(`home-assistant.sidebar.diagnostics.${key}`);

function openDiagnostics() {
    const dialog = openCopyDialog({
        heading: text('environment_data'),
        text: text('fetching_data'),
        copyLabel: text('copy'),
        copied: text('copied'),
        copyFailed: text('copy_failed'),
    });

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
