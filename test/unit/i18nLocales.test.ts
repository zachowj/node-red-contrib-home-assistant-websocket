import { lstatSync, readdirSync, readFileSync } from 'fs';
import { join, relative } from 'path';
import { describe, expect, it } from 'vitest';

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
