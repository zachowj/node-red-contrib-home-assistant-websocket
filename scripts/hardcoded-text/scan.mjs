import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { Linter } from 'eslint';
import fastGlob from 'fast-glob';
import tseslint from 'typescript-eslint';

import { EDITOR_FILES, NOT_SHIPPED } from './eslint.mjs';
import { findHtmlText } from './html.mjs';
import { createRule } from './rule.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));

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
