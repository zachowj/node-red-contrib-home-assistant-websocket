import { describe, expect, it, vi } from 'vitest';

import { destroyCodeEditor } from '../../../src/editor/node-red/codeEditor';

type Editor = Parameters<typeof destroyCodeEditor>[0];

describe('destroyCodeEditor', () => {
    it('disposes a Monaco editor before destroying it', () => {
        const calls: string[] = [];
        const editor = {
            dispose: vi.fn(() => calls.push('dispose')),
            destroy: vi.fn(() => calls.push('destroy')),
        } as unknown as Editor;

        destroyCodeEditor(editor);

        expect(calls).toEqual(['dispose', 'destroy']);
    });

    it('destroys an Ace editor that has no dispose()', () => {
        const destroy = vi.fn();
        const editor = { destroy } as unknown as Editor;

        destroyCodeEditor(editor);

        expect(destroy).toHaveBeenCalledOnce();
    });

    it('ignores a missing editor', () => {
        expect(() => destroyCodeEditor(undefined)).not.toThrow();
    });
});
