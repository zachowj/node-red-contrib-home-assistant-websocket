import '@ha-websocket/editor-components/components/HaDialog/HaStorageDialog';

import type {
    ContextStores,
    HaStorageDialog,
    StoreChoice,
} from '@ha-websocket/editor-components/components/HaDialog/HaStorageDialog';
import {
    openDialog,
    whenNoDialog,
} from '@ha-websocket/editor-components/open-dialog';
import { EditorRED } from 'node-red';

import { i18n } from '../i18n';
import { adminGet, adminPost } from '../node-red/requests';

declare const RED: EditorRED;

interface StoreInfo extends ContextStores {
    ready: boolean;
    failed: boolean;
    legacyImported: boolean;
    migrationNotificationPending: boolean;
    migrationPending: boolean;
    persistenceConfirmed: boolean;
}

const storagePath = 'homeassistant/storage';
const contextStorageDocsUrl =
    'https://zachowj.github.io/node-red-contrib-home-assistant-websocket/getting-started.html#context-storage';
let startupNotificationShown = false;
const persistenceWarningKey =
    'node-red-contrib-home-assistant-websocket.persistence-warning-dismissed';

const text = (key: string) => i18n(`home-assistant.sidebar.storage.${key}`);

/** Shows a passing message, after a dialog that would cover it. */
function notify(key: string, ...type: ['success' | 'error'] | []) {
    whenNoDialog(() => RED.notify(text(key), ...type));
}

function showPersistenceWarning(store: string, key: string) {
    const dismissalKey = `${persistenceWarningKey}.${key}.${store}`;
    const rememberDismissal = () => {
        try {
            localStorage.setItem(dismissalKey, 'true');
        } catch {
            // The warning remains dismissible if storage is unavailable.
        }
    };
    let dismissed = false;
    try {
        dismissed = localStorage.getItem(dismissalKey) === 'true';
    } catch {
        // Storage may be disabled by the browser.
    }
    if (dismissed) return;

    const title = document.createElement('strong');
    title.textContent = text(`${key}_title`);
    const body = document.createElement('p');
    body.textContent = text(key);
    const message = document.createElement('div');
    message.append(title, body);

    // @ts-expect-error - Any element works, not only a jQuery one
    const notification = RED.notify(message, {
        type: 'warning',
        fixed: true,
        buttons: [
            {
                text: text('choose_store'),
                click: () => {
                    rememberDismissal();
                    notification.close();
                    RED.sidebar.show('ha_sidebar');
                    openStorageDialog();
                },
            },
            {
                text: text('read_setup_guide'),
                click: () => {
                    window.open(
                        contextStorageDocsUrl,
                        '_blank',
                        'noopener,noreferrer',
                    );
                },
            },
            {
                text: text('ignore'),
                click: () => {
                    rememberDismissal();
                    notification.close();
                },
            },
        ],
    }) as HTMLDivElement & { close: () => void };
    notification.classList.add('ha-notification-wrap-buttons');
    notification.addEventListener('click', rememberDismissal, {
        capture: true,
        once: true,
    });
}

function notifyOnStartup(data: StoreInfo) {
    if (startupNotificationShown) return;
    if (data.legacyImported && data.migrationPending) {
        startupNotificationShown = true;
        showPersistenceWarning(data.selectedStore, 'migration_pending');
    } else if (!data.persistenceConfirmed) {
        startupNotificationShown = true;
        showPersistenceWarning(data.selectedStore, 'persistence_warning');
    } else if (data.migrationNotificationPending && !data.migrationPending) {
        startupNotificationShown = true;
        adminPost<{ show: boolean }>(
            'homeassistant/storage/migration-notification',
        ).then(
            ({ show }) => {
                if (show) notify('migration_completed', 'success');
            },
            () => notify('migration_notification_failed', 'error'),
        );
    }
}

function openStorageDialog() {
    const dialog = document.createElement('ha-ws-storage-dialog');
    dialog.heading = text('title');
    dialog.docsUrl = contextStorageDocsUrl;
    dialog.labels = {
        store: text('label'),
        default: text('default'),
        unavailable: text('unavailable'),
        generalWarning: text('warning'),
        resetsWarning: text('persistence_warning'),
        persistentWarning: text('persistent_warning'),
        confirmPersistence: text('confirm_persistence'),
        confirmPersistenceHelp: text('confirm_persistence_help'),
        docs: text('context_docs'),
        save: text('save'),
        cancel: i18n('editor-components.common.cancel'),
    };
    dialog.addEventListener('save-store', (event) =>
        saveStore(dialog, (event as CustomEvent<StoreChoice>).detail),
    );
    openDialog(dialog);

    adminGet<StoreInfo>(storagePath).then(
        (data) => {
            dialog.stores = data;
            if (data.failed) dialog.status = text('failed');
            else if (!data.ready) dialog.status = text('waiting');
        },
        () => (dialog.status = text('failed_fetch')),
    );
}

function saveStore(dialog: HaStorageDialog, choice: StoreChoice) {
    if (
        choice.store !== dialog.stores?.selectedStore &&
        !window.confirm(text('confirm'))
    ) {
        return;
    }
    dialog.saving = true;
    adminPost<StoreInfo>(storagePath, choice).then(
        ({ failed, ready }) => {
            dialog.open = false;
            notify(failed ? 'failed' : ready ? 'saved' : 'waiting');
        },
        () => {
            dialog.saving = false;
            if (dialog.open) dialog.status = text('failed_save');
            else notify('failed_save', 'error');
        },
    );
}

export function setupStorageButton() {
    // Without the stores there is nothing to tell
    adminGet<StoreInfo>(storagePath).then(notifyOnStartup, () => {});

    const button = document.getElementById('home-assistant-storage-button');
    if (!button) return;
    button.title = text('title');
    button.setAttribute('aria-label', text('title'));
    button.addEventListener('click', (event) => {
        event.preventDefault();
        openStorageDialog();
    });
}
