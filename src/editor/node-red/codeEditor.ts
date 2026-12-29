import type { EditorRED } from 'node-red';

declare const RED: EditorRED;

/** Node-RED's own code editor, in the element with the id `id`. */
export const createCodeEditor = (id: string, value: string) =>
    RED.editor.createEditor({ id, mode: 'ace/mode/text', value });
