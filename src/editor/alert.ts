import '@ha-websocket/editor-components/components/HaAlert/HaAlert';

/** A new banner with this id, at the top of the open edit dialog. */
export function prependAlert(id: string) {
    const alert = document.createElement('ha-ws-alert');
    alert.id = id;
    document.getElementById('dialog-form')?.prepend(alert);

    return alert;
}
