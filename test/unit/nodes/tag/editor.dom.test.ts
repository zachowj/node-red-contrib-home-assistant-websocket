// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TAGS_ALL } from '../../../../src/const';
import type TagEditorType from '../../../../src/nodes/tag/editor';

vi.mock('../../../../src/editor/ha', () => ({
    default: {},
    NodeCategory: {},
    NodeColor: {},
}));

let editor: typeof TagEditorType;

function saveTags(tags: string[]): string[] {
    document.body.innerHTML = `
        <div id="tags"></div>
        <div id="devices"></div>
        <div id="tag-outputs"></div>`;
    Object.assign(document.getElementById('tags')!, { value: tags });
    Object.assign(document.getElementById('devices')!, { value: [] });
    Object.assign(document.getElementById('tag-outputs')!, { value: [] });
    const node = {} as { tags: string[] };
    editor.oneditsave!.call(node as any);
    return node.tags;
}

const isValid = (tags: string[]) =>
    editor.defaults.tags.validate!.call({} as any, tags, undefined);

describe('tag editor', () => {
    beforeEach(async () => {
        vi.stubGlobal('RED', {
            _: (id: string) => id,
            settings: { get: (_: string, def: unknown) => def },
        });
        editor = (await import('../../../../src/nodes/tag/editor')).default;
    });

    it('drops blank and repeated tags on save', () => {
        expect(saveTags([TAGS_ALL, '', 'abc', ' ', 'abc'])).toEqual([
            TAGS_ALL,
            'abc',
        ]);
        expect(saveTags([''])).toEqual([]);
    });

    it.each([[[]], [['']], [['', ' ']]])('rejects %j', (tags) => {
        expect(isValid(tags)).toBe(false);
    });

    it.each([[['abc']], [['', 'abc']], [[TAGS_ALL]]])('accepts %j', (tags) => {
        expect(isValid(tags)).toBe(true);
    });
});
