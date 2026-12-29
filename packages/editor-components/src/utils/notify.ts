export interface NotifyDetail {
    /** A string is HTML; an `Error` or an element shows as text. */
    message: string | Error | HTMLElement;
    /** Node-RED's plain notification without one. */
    type?: 'success' | 'error';
}

/**
 * Fires `ha-ws-notify` `{message, type}` from `host`: something to tell the
 * user, which the node editor shows as a Node-RED notification.
 */
export default function notify(host: HTMLElement, detail: NotifyDetail) {
    host.dispatchEvent(
        new CustomEvent('ha-ws-notify', {
            detail,
            bubbles: true,
            composed: true,
        }),
    );
}

declare global {
    interface HTMLElementEventMap {
        'ha-ws-notify': CustomEvent<NotifyDetail>;
    }
}
