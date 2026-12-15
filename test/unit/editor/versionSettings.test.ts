import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';
import { getExposedSettings } from '../../../src/helpers/exposed-settings';

const SRC = join(__dirname, '../../../src');
const editorEntry = readFileSync(join(SRC, 'editor.ts'), 'utf8');

// `import XEditor from './nodes/x/editor'` and
// `RED.nodes.registerType(NodeType.X, XEditor)` pair a node type with the file
// that holds its editor
const importPaths = new Map(
    [...editorEntry.matchAll(/import (\w+) from '(\.\/nodes\/[^']+)'/g)].map(
        ([, name, path]) => [name, path],
    ),
);
const registrations = [
    ...editorEntry.matchAll(/registerType\(NodeType\.(\w+), (\w+)\)/g),
].map(([, key, name]) => ({
    type: NodeType[key as keyof typeof NodeType],
    path: importPaths.get(name)!,
}));

function editorSource(path: string): string {
    const base = join(SRC, path);
    const file = [`${base}.ts`, join(base, 'index.ts')].find(existsSync);
    return readFileSync(file!, 'utf8');
}

describe('editor version settings', () => {
    it('finds the registered editors', () => {
        expect(registrations.length).toBeGreaterThan(30);
    });

    it.each(registrations)(
        '$type reads its own version setting',
        ({ type, path }) => {
            const [expected] = Object.keys(getExposedSettings(type).settings);
            const keys = [
                ...editorSource(path).matchAll(
                    /settings\.get\(\s*'(\w+Version)'/g,
                ),
            ].map(([, key]) => key);

            expect(keys).toContain(expected);
            expect(keys.filter((key) => key !== expected)).toStrictEqual([]);
        },
    );
});
