// Merge every locale.json into the committed English file, the one file
// translations are made from (agents/adr/0008)
import fastGlob from 'fast-glob';
import fs from 'fs/promises';
import mergeJson from 'merge-json';
import path from 'path';
import { fileURLToPath } from 'url';

export const ENGLISH_FILE = 'locales/en-US/index.json';

/** The text of the English file, built from the locale.json files */
export const mergeLocales = async (rootDir) => {
    const files = await fastGlob(
        ['src/**/locale.json', 'packages/editor-components/src/**/locale.json'],
        { cwd: rootDir, absolute: true },
    );
    // fast-glob's order varies, and the order of the keys must not
    const contents = await Promise.all(
        files
            .sort()
            .map(async (file) => JSON.parse(await fs.readFile(file, 'utf-8'))),
    );
    const merged = contents.reduce(
        (acc, content) => mergeJson.merge(acc, content),
        {},
    );

    return `${JSON.stringify(merged, null, 2)}\n`;
};

export const writeEnglishFile = async (rootDir) => {
    const outputPath = path.join(rootDir, ENGLISH_FILE);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, await mergeLocales(rootDir));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    await writeEnglishFile(path.join(import.meta.dirname, '..'));
}
