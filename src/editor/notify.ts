import { EditorRED } from 'node-red';

declare const RED: EditorRED;

/** A notification of plain text: `RED.notify` takes a string as HTML */
export function notifyText(text: string): void {
    const message = document.createElement('p');
    message.textContent = text;
    RED.notify(message as any);
}
