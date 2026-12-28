// Compare each translation with the committed English file. Placeholders and
// HTML tags must match; missing and leftover strings are only reported
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

import { ENGLISH_FILE } from './merge-locales.mjs';

const LOCALES_DIR = path.dirname(path.dirname(ENGLISH_FILE));
const ENGLISH = path.basename(path.dirname(ENGLISH_FILE));

// A tag starts with a letter, so the comparison operators "<" and "<=" don't count
const PLACEHOLDERS_AND_TAGS = /__\w+?__|<\/?[a-z][^<>]*>/gi;

// Sorted, since a translation may put them in another order
const signature = (text) =>
    JSON.stringify((String(text).match(PLACEHOLDERS_AND_TAGS) ?? []).sort());

const flatten = (value, prefix = '') =>
    Object.entries(value).flatMap(([name, child]) => {
        const key = prefix ? `${prefix}.${name}` : name;
        return child && typeof child === 'object'
            ? flatten(child, key)
            : [[key, child]];
    });

const languageFile = (rootDir, language) =>
    path.join(rootDir, LOCALES_DIR, language, 'index.json');

const readStrings = async (file) =>
    new Map(flatten(JSON.parse(await fs.readFile(file, 'utf-8'))));

/**
 * The keys that are wrong in each language: `mismatched` placeholders or tags,
 * `missing` from the translation, and `leftover` from removed English
 */
export const checkTranslations = async (rootDir) => {
    const english = await readStrings(path.join(rootDir, ENGLISH_FILE));
    const entries = await fs.readdir(path.join(rootDir, LOCALES_DIR), {
        withFileTypes: true,
    });
    const languages = entries
        .filter((entry) => entry.isDirectory() && entry.name !== ENGLISH)
        .map((entry) => entry.name)
        .sort();

    const report = {};
    for (const language of languages) {
        const strings = await readStrings(languageFile(rootDir, language));
        report[language] = {
            mismatched: [...strings.keys()].filter(
                (key) =>
                    english.has(key) &&
                    signature(strings.get(key)) !== signature(english.get(key)),
            ),
            missing: [...english.keys()].filter((key) => !strings.has(key)),
            leftover: [...strings.keys()].filter((key) => !english.has(key)),
        };
    }

    return report;
};

const remove = (tree, [name, ...rest]) => {
    if (rest.length) {
        remove(tree[name], rest);
        if (Object.keys(tree[name]).length) return;
    }
    delete tree[name];
};

/**
 * Remove the mismatched strings, so that they show in English. Returns the keys
 * removed from each language
 */
export const pruneTranslations = async (rootDir) => {
    const removed = {};
    const report = await checkTranslations(rootDir);
    for (const [language, { mismatched }] of Object.entries(report)) {
        if (!mismatched.length) continue;

        const file = languageFile(rootDir, language);
        const tree = JSON.parse(await fs.readFile(file, 'utf-8'));
        for (const key of mismatched) {
            remove(tree, key.split('.'));
        }
        await fs.writeFile(file, `${JSON.stringify(tree, null, 2)}\n`);
        removed[language] = mismatched;
    }

    return removed;
};

// `--prune` removes, and without it the full report is printed
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const rootDir = path.join(import.meta.dirname, '..');
    if (process.argv.includes('--prune')) {
        for (const [language, keys] of Object.entries(
            await pruneTranslations(rootDir),
        )) {
            for (const key of keys) console.log(`removed ${language}: ${key}`);
        }
    } else {
        const report = await checkTranslations(rootDir);
        for (const [language, kinds] of Object.entries(report)) {
            for (const [kind, keys] of Object.entries(kinds)) {
                console.log(`${language}: ${keys.length} ${kind}`);
                for (const key of keys) console.log(`  ${key}`);
            }
            if (kinds.mismatched.length) process.exitCode = 1;
        }
    }
}
