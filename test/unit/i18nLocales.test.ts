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
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    checkTranslations,
    pruneTranslations,
} from '../../scripts/check-translations.mjs';
import { ENGLISH_FILE, mergeLocales } from '../../scripts/merge-locales.mjs';
import { NodeCategory } from '../../src/editor/ha';

// `ha` names its output value types as it loads
vi.hoisted(() => vi.stubGlobal('RED', { _: (id: string) => id }));

const root = process.cwd();

function listFiles(dir: string, accept: (path: string) => boolean): string[] {
    const result: string[] = [];
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (lstatSync(path).isDirectory()) {
            if (name !== 'node_modules') {
                result.push(...listFiles(path, accept));
            }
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

const englishKeys = flattenKeys(
    JSON.parse(readFileSync(join(root, ENGLISH_FILE), 'utf8')) as Record<
        string,
        unknown
    >,
);

const sources = [
    ...listFiles(join(root, 'src'), (path) => /\.(ts|html)$/.test(path)),
    ...listFiles(join(root, 'packages/editor-components/src'), (path) =>
        /(?<!\.(spec|stories))\.ts$/.test(path),
    ),
].map((file) => ({
    name: relative(root, file),
    text: readFileSync(file, 'utf8'),
}));

/**
 * The keys that code builds at run time. A key that matches none of these has
 * to be written out in the source
 */
const BUILT_AT_RUN_TIME = [
    // Node-RED: the headers of the palette categories
    /^palette\.label\./,
    // editor-components: t(`…${name}`)
    /^editor-components\.(common\.(addKind|kind|comparator)|conditions\.(cast|group)|fieldForm\.(problem|source)|menu|actionImport\.error)\./,
    /^editor-components\.(stateConstraintList\.propertyType|customOutputList\.sendWhen)\./,
    // value entity: the palette name, `${type}.node.name`
    /^ha-(number|select|text|time-entity|sensor|binary-sensor)\.node\.name$/,
    /^editor-components\.ruleList\.(addRule|property)\./,
    // unit of a duration field
    /^editor-components\.common\.(days|hours|minutes|seconds|milliseconds)$/,
    /^home-assistant\.label\.entity_state_cast\.option\./,
    /^home-assistant\.service\.issue\./,
    /^home-assistant\.service\.upgrade_notice\./,
    /^home-assistant\.sidebar\.(configs|diagnostics|issues|stacks|storage)\./,
    /^home-assistant\.ui\.(integration_alert|migrations)\./,
    /^editor-components\.actionConvert\.(?!button$)/,
    /^editor-components\.deviceForm\.failedToFetch/,
    /^editor-components\.entityConfigForm\./,
    /^home-assistant\.conditions\.state_option\./,
    /^trigger-state\.(issue|copy)\./,
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('translation keys', function () {
    it('only uses literal keys that exist in a locale.json', function () {
        const known = new Set(
            englishKeys.flatMap((key) =>
                key
                    .split('.')
                    .map((_, index, parts) =>
                        parts.slice(0, index + 1).join('.'),
                    ),
            ),
        );
        const prefixes = [
            ...new Set(englishKeys.map((key) => key.split('.')[0])),
        ];
        // quoted in code, or after the [attribute] or ; of a data-i18n
        const keyPattern = new RegExp(
            `(?<=['"\`\\];])(?:${prefixes.map(escape).join('|')})(?:\\.[A-Za-z0-9_-]+)+(?=['"\`;])`,
            'g',
        );
        const missing = sources.flatMap(({ name, text }) =>
            [...text.matchAll(keyPattern)]
                // the palette icons are named like a node
                .filter(([key]) => !known.has(key) && !key.endsWith('.svg'))
                .map(([key]) => `${name}: ${key}`),
        );

        expect(missing).toEqual([]);
    });

    it('has no string that nothing uses', function () {
        const code = sources.map(({ text }) => text).join('\n');
        const isWritten = (key: string) => {
            // the lib leaves its own prefix out: t('menu.more')
            const written = key.replace(/^editor-components\./, '');
            return new RegExp(
                `(?<![\\w.-])(editor-components\\.)?${escape(written)}(?![\\w.-])`,
            ).test(code);
        };
        const unused = englishKeys.filter(
            (key) =>
                !isWritten(key) &&
                !BUILT_AT_RUN_TIME.some((pattern) => pattern.test(key)),
        );

        expect(unused).toEqual([]);
    });
});

describe('palette categories', function () {
    it('have the header Node-RED shows without a translation', function () {
        const { palette } = JSON.parse(
            readFileSync(join(root, ENGLISH_FILE), 'utf8'),
        ) as { palette: { label: Record<string, string> } };
        const categories = Object.values(NodeCategory).filter(
            (category) => category !== NodeCategory.Config,
        );

        expect(palette.label).toEqual(
            Object.fromEntries(
                categories.map((category) => [
                    category,
                    category.replace(/_/g, ' '),
                ]),
            ),
        );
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
