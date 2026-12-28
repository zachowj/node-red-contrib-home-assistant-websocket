import {
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { dirname, join, relative } from 'path';
import { afterEach, describe, expect, it } from 'vitest';

import {
    checkTranslations,
    pruneTranslations,
} from '../../scripts/check-translations.mjs';
import { ENGLISH_FILE, mergeLocales } from '../../scripts/merge-locales.mjs';

const root = process.cwd();
const keyPattern =
    /['"`]((?:home-assistant|ha-[a-z0-9-]+|homeassistant)\.[a-z0-9_-]+(?:\.[a-z0-9_-]+)+)['"`]/g;

function listFiles(dir: string, accept: (path: string) => boolean): string[] {
    const result: string[] = [];
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (lstatSync(path).isDirectory()) {
            result.push(...listFiles(path, accept));
        } else if (accept(path)) {
            result.push(path);
        }
    }
    return result;
}

function flattenKeys(value: Record<string, unknown>, prefix = ''): string[] {
    const keys: string[] = [];
    for (const [name, child] of Object.entries(value)) {
        const key = prefix ? `${prefix}.${name}` : name;
        if (child && typeof child === 'object') {
            keys.push(...flattenKeys(child as Record<string, unknown>, key));
        } else {
            keys.push(key);
        }
    }
    return keys;
}

function localeKeys(): Set<string> {
    const keys = new Set<string>();
    const files = [
        ...listFiles(join(root, 'src'), (path) => path.endsWith('locale.json')),
        ...listFiles(join(root, 'packages'), (path) =>
            path.endsWith('locale.json'),
        ),
    ];
    for (const file of files) {
        for (const key of flattenKeys(
            JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>,
        )) {
            keys.add(key);
        }
    }
    return keys;
}

describe('translation keys', function () {
    it('only uses literal keys that exist in a locale.json', function () {
        const keys = localeKeys();
        const namespaces = [...keys].flatMap((key) =>
            key
                .split('.')
                .map((_, index, parts) => parts.slice(0, index).join('.')),
        );
        const namespaceSet = new Set(namespaces);
        const missing: string[] = [];

        for (const file of listFiles(join(root, 'src'), (path) =>
            path.endsWith('.ts'),
        )) {
            const source = readFileSync(file, 'utf8');
            for (const match of source.matchAll(keyPattern)) {
                const key = match[1];
                if (keys.has(key) || namespaceSet.has(key)) continue;
                missing.push(`${relative(root, file)}: ${key}`);
            }
        }

        expect(missing).toEqual([]);
    });
});

describe('committed English file', function () {
    it('matches what the locale.json files merge into', async function () {
        const committed = readFileSync(join(root, ENGLISH_FILE), 'utf8');

        expect(
            committed === (await mergeLocales(root)),
            `${ENGLISH_FILE} is out of date: run \`pnpm locales:merge\``,
        ).toBe(true);
    });
});

const fixtures: string[] = [];

/** A repo root that holds only the given locale files */
function localeFixture(languages: Record<string, unknown>): string {
    const rootDir = mkdtempSync(join(tmpdir(), 'locales-'));
    fixtures.push(rootDir);
    for (const [language, content] of Object.entries(languages)) {
        const path = join(rootDir, 'locales', language, 'index.json');
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify(content, null, 2));
    }
    return rootDir;
}

function removeFixtures(): void {
    for (const rootDir of fixtures.splice(0)) {
        rmSync(rootDir, { recursive: true });
    }
}

describe('translation check', function () {
    afterEach(removeFixtures);

    it('accepts placeholders and tags that moved within the string', async function () {
        const rootDir = localeFixture({
            'en-US': { node: { a: '<b>__name__</b> has __count__' } },
            de: { node: { a: '__count__ hat <b>__name__</b>' } },
        });

        const { de } = await checkTranslations(rootDir);

        expect(de.mismatched).toEqual([]);
    });

    it.each([
        ['a lost placeholder', 'Remove __name__', 'Entfernen'],
        ['a renamed placeholder', 'Remove __name__', '__nom__ entfernen'],
        ['an added placeholder', 'Remove', '__name__ entfernen'],
        ['a repeated placeholder', '__a__', '__a__ __a__'],
        ['a lost tag', 'Click <b>Done</b>', 'Fertig klicken'],
        ['a changed tag', 'Click <b>Done</b>', '<i>Fertig</i> klicken'],
        ['an unclosed tag', 'Click <b>Done</b>', '<b>Fertig klicken'],
        ['a changed link', '<a href="/a">x</a>', '<a href="/b">x</a>'],
    ])('finds %s', async function (_, english, translation) {
        const rootDir = localeFixture({
            'en-US': { node: { a: english } },
            de: { node: { a: translation } },
        });

        const { de } = await checkTranslations(rootDir);

        expect(de.mismatched).toEqual(['node.a']);
    });

    it('does not read comparison operators as tags', async function () {
        const rootDir = localeFixture({
            'en-US': { node: { less: '<=', text: 'a < b > c' } },
            de: { node: { less: '<=', text: 'b > a' } },
        });

        const { de } = await checkTranslations(rootDir);

        expect(de.mismatched).toEqual([]);
    });

    it('lists missing and leftover strings per language, apart from broken ones', async function () {
        const rootDir = localeFixture({
            'en-US': { node: { a: 'A', b: 'B __x__' } },
            de: { node: { a: 'A', old: 'Old __y__' } },
            sk: { node: { a: 'A', b: 'B __x__' } },
        });

        expect(await checkTranslations(rootDir)).toEqual({
            de: {
                mismatched: [],
                missing: ['node.b'],
                leftover: ['node.old'],
            },
            sk: { mismatched: [], missing: [], leftover: [] },
        });
    });
});

describe('pruning translations', function () {
    afterEach(removeFixtures);

    const read = (rootDir: string, language: string) =>
        readFileSync(join(rootDir, 'locales', language, 'index.json'), 'utf8');

    it('removes the broken strings and the groups they leave empty', async function () {
        const rootDir = localeFixture({
            'en-US': {
                node: { group: { a: 'A __x__' }, b: '<b>B</b>', c: 'C' },
            },
            de: {
                node: {
                    group: { a: 'A' },
                    b: 'B',
                    c: 'C',
                    old: 'Old __y__',
                },
            },
        });
        const english = read(rootDir, 'en-US');

        expect(await pruneTranslations(rootDir)).toEqual({
            de: ['node.group.a', 'node.b'],
        });
        expect(read(rootDir, 'de')).toBe(
            '{\n  "node": {\n    "c": "C",\n    "old": "Old __y__"\n  }\n}\n',
        );
        expect(read(rootDir, 'en-US')).toBe(english);
    });

    it('leaves a file without broken strings as it is', async function () {
        const rootDir = localeFixture({
            'en-US': { node: { a: 'A' } },
            de: { node: { a: 'A' } },
        });
        const before = read(rootDir, 'de');

        expect(await pruneTranslations(rootDir)).toEqual({});
        expect(read(rootDir, 'de')).toBe(before);
    });
});

describe('committed translations', function () {
    it('keep the placeholders and tags of English', async function () {
        const report = await checkTranslations(root);

        for (const [language, { missing, leftover }] of Object.entries(
            report,
        )) {
            console.log(
                `${language}: ${missing.length} missing, ${leftover.length} leftover`,
            );
        }
        const broken = Object.entries(report).flatMap(
            ([language, { mismatched }]) =>
                mismatched.map((key) => `${language}: ${key}`),
        );

        expect(
            broken,
            'placeholders or tags differ from English: fix them, or run `pnpm locales:prune` (`pnpm locales:check` lists every string)',
        ).toEqual([]);
    });
});
