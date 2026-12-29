import '@ha-websocket/editor-components/components/HaAlert/HaAlert';

/** Puts a banner at the top of the open edit tray, below its help bar. */
export function prependToTray(alert: HTMLElement) {
    const form = document.getElementById('dialog-form');
    const helpBar = form?.querySelector(':scope > ha-ws-help-bar');
    if (helpBar) {
        helpBar.after(alert);
    } else {
        form?.prepend(alert);
    }
}

/** A new banner with this id, at the top of the open edit dialog. */
export function prependAlert(id: string) {
    const alert = document.createElement('ha-ws-alert');
    alert.id = id;
    prependToTray(alert);

    return alert;
}
