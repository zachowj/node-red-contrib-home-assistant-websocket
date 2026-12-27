import type { HaDialog } from '@ha-websocket/editor-components/components/HaDialog/HaDialog';

const openDialogs = new Set<HTMLElement>();
let waiting: (() => void)[] = [];

/**
 * Puts a `ha-ws-dialog`, or a component built on one, in the page and opens it.
 * It is removed when it closes.
 */
export function openDialog(dialog: HTMLElement & Pick<HaDialog, 'open'>): void {
    dialog.addEventListener('dialog-close', () => {
        dialog.remove();
        openDialogs.delete(dialog);
        if (openDialogs.size > 0) return;
        const callbacks = waiting;
        waiting = [];
        callbacks.forEach((callback) => callback());
    });
    openDialogs.add(dialog);
    document.body.append(dialog);
    dialog.open = true;
}

/**
 * Runs `callback` once no dialog is open, which may be now. For a `RED.notify`
 * that goes away by itself: a dialog covers it, whatever its z-index.
 */
export function whenNoDialog(callback: () => void): void {
    if (openDialogs.size > 0) waiting.push(callback);
    else callback();
}
