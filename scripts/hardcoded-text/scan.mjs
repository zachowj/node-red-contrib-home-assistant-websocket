import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Linter } from 'eslint';
import fastGlob from 'fast-glob';
import tseslint from 'typescript-eslint';

import { findHtmlText } from './html.mjs';
import { createRule } from './rule.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

/** The TypeScript the lint rule covers, relative to the repo root */
export const EDITOR_FILES = [
    'src/editor.ts',
    'src/editor/**/*.ts',
    'src/nodes/**/editor.ts',
    'src/nodes/**/editor/**/*.ts',
    'packages/editor-components/src/**/*.ts',
];

/** Files in those folders that no user sees */
export const NOT_SHIPPED = [
    '**/*.{spec,stories}.ts',
    '**/*.d.ts',
    'packages/editor-components/src/test-helpers/**',
    'packages/editor-components/src/utils/field-kind-samples.ts',
    'packages/editor-components/src/components/ConditionsEditorDemo/**',
];

const list = (patterns, ignore) =>
    fastGlob(patterns, { cwd: root, ignore }).then((files) => files.sort());
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

/**
 * Every hardcoded string in the editor, listed or not
 * @returns {Promise<{ file: string, text: string }[]>}
 */
export async function findHardcodedText() {
    const linter = new Linter({ cwd: root });
    /** The strings of the file being linted */
    let texts = [];
    const config = [
        {
            files: ['**/*.ts'],
            languageOptions: { parser: tseslint.parser },
            plugins: {
                local: {
                    rules: { text: createRule((text) => texts.push(text)) },
                },
            },
            rules: { 'local/text': 'error' },
        },
    ];
    const fromCode = (await list(EDITOR_FILES, NOT_SHIPPED)).flatMap((file) => {
        texts = [];
        const messages = linter.verify(read(file), config, {
            filename: path.join(root, file),
        });
        const fatal = messages.find((message) => message.fatal);
        if (fatal) throw new Error(`${file}: ${fatal.message}`);
        return texts.map((text) => ({ file, text }));
    });
    const fromHtml = (await list(['src/**/*.html'])).flatMap((file) =>
        findHtmlText(read(file)).map(({ text }) => ({ file, text })),
    );
    return [...fromCode, ...fromHtml];
}
