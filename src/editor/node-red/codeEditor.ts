import type { EditorRED } from 'node-red';

declare const RED: EditorRED;

/** Node-RED's own code editor, in the element with the id `id`. */
export const createCodeEditor = (id: string, value: string) =>
    RED.editor.createEditor({ id, mode: 'ace/mode/text', value });

type CodeEditor = ReturnType<typeof createCodeEditor> & {
    dispose?: () => void;
};

/**
 * Destroys Node-RED's code editor. A Monaco editor is disposed before its
 * model, which `destroy()` disposes first, or it logs "Model is disposed!"
 * while tearing down. Ace has no `dispose()`, so it is only called when
 * present.
 */
export const destroyCodeEditor = (editor: CodeEditor | undefined) => {
    if (typeof editor?.dispose === 'function') {
        editor.dispose();
    }
    editor?.destroy();
};
