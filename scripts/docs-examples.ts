/**
 * Migrates every example flow under `examples/` to the latest version of each
 * Home Assistant node, using the runtime's own migrations.
 *
 *   pnpm docs:examples [--check]
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'fs';
import { join, relative, resolve, sep } from 'path';
import { fileURLToPath } from 'url';
import { isDeepStrictEqual } from 'util';

import { getCurrentVersion, migrate } from '../src/helpers/migrate';

const ACTIONABLE = 'cookbook/actionable-notifications-subflow-for-android';
const HOLIDAY = 'cookbook/holiday-lights-scheduler-and-demo-mode-for-wled';

/** Examples kept at an old version on purpose; never migrated. */
export const HISTORICAL_EXAMPLES = [
    `${ACTIONABLE}/subflow_1_1_0.json`,
    `${ACTIONABLE}/subflow_1_0_1.json`,
    `${ACTIONABLE}/subflow_1_0_0.json`,
    `${ACTIONABLE}/subflow.json`,
    `${HOLIDAY}/holiday-lights-scheduler-and-demo-mode-for-wled_v0.json`,
];

const DEPRECATED_TYPE = 'ha-entity';
const NO_PAGE = '(no docs page)';

export interface StaleNode {
    file: string;
    node: string;
    type: string;
}

export interface MigrateExamplesOptions {
    /** Folder holding `examples/` and `docs/` */
    root: string;
    /** Paths relative to `examples/` to skip */
    historical?: string[];
    /** Write nothing; fail when a non-historical example is stale */
    check?: boolean;
}

export interface MigrateExamplesResult {
    /** Files (relative to `examples/`) changed, or that would change in check mode */
    changed: string[];
    /** Docs page -> changed example flows it references */
    report: Record<string, string[]>;
    warnings: string[];
    stale: StaleNode[];
    exitCode: number;
}

function walk(dir: string, ext: string): string[] {
    let entries: string[];
    try {
        entries = readdirSync(dir);
    } catch {
        return [];
    }
    return entries.sort().flatMap((entry) => {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) {
            return entry === 'node_modules' ? [] : walk(path, ext);
        }
        return path.endsWith(ext) ? [path] : [];
    });
}

const posix = (path: string) => path.split(sep).join('/');

function isMigratable(node: any): boolean {
    return (
        node !== null &&
        typeof node === 'object' &&
        typeof node.type === 'string' &&
        node.type !== DEPRECATED_TYPE &&
        getCurrentVersion(node.type) > 0
    );
}

function findDocsReferences(root: string): Record<string, string[]> {
    const references: Record<string, string[]> = {};
    const patterns = [
        /@\[code(?:\{[^}]*\})?\]\(@examples\/([^)\s]+)\)/g,
        /<ExampleFlow\b[^>]*?\bpath\s*=\s*["']([^"']+)["']/g,
    ];
    for (const file of walk(join(root, 'docs'), '.md')) {
        const page = posix(relative(root, file));
        const text = readFileSync(file, 'utf8');
        for (const pattern of patterns) {
            for (const match of text.matchAll(pattern)) {
                (references[match[1]] ??= []).push(page);
            }
        }
    }
    return references;
}

export function migrateExamples({
    root,
    historical = HISTORICAL_EXAMPLES,
    check = false,
}: MigrateExamplesOptions): MigrateExamplesResult {
    const examplesDir = join(root, 'examples');
    const skip = new Set(historical);
    const changed: string[] = [];
    const warnings: string[] = [];
    const stale: StaleNode[] = [];

    for (const path of walk(examplesDir, '.json')) {
        const file = posix(relative(examplesDir, path));
        if (skip.has(file)) continue;

        const original = JSON.parse(readFileSync(path, 'utf8'));
        const isArray = Array.isArray(original);
        const nodes: any[] = isArray ? original : [original];

        for (const node of nodes) {
            if (node?.type === DEPRECATED_TYPE) {
                warnings.push(
                    `${file}: node ${node.id} uses the deprecated ${DEPRECATED_TYPE} node; rewrite it by hand`,
                );
            }
        }

        const migrated = nodes.map((node) =>
            isMigratable(node) ? migrate(structuredClone(node)) : node,
        );
        let fileChanged = false;
        migrated.forEach((node, i) => {
            if (isDeepStrictEqual(node, nodes[i])) return;
            fileChanged = true;
            stale.push({ file, node: node.id, type: node.type });
        });
        if (!fileChanged) continue;

        changed.push(file);
        if (!check) {
            const output = isArray ? migrated : migrated[0];
            writeFileSync(path, JSON.stringify(output, null, 4) + '\n');
        }
    }

    const references = findDocsReferences(root);
    const report: Record<string, string[]> = {};
    for (const file of changed) {
        for (const page of [...new Set(references[file] ?? [NO_PAGE])]) {
            (report[page] ??= []).push(file);
        }
    }

    return {
        changed,
        report: Object.fromEntries(Object.entries(report).sort()),
        warnings,
        stale: check ? stale : [],
        exitCode: check && stale.length > 0 ? 1 : 0,
    };
}

function main(argv: string[]): number {
    const check = argv.includes('--check');
    const root = resolve(fileURLToPath(import.meta.url), '..', '..');
    const result = migrateExamples({ root, check });

    for (const warning of result.warnings) console.warn(`warning: ${warning}`);

    if (check) {
        for (const { file, node, type } of result.stale) {
            console.error(`stale: examples/${file}: ${type} node ${node}`);
        }
        if (result.exitCode) {
            console.error('Run `pnpm docs:examples` to migrate the examples.');
        }
        return result.exitCode;
    }

    if (result.changed.length === 0) {
        console.log('All example flows are up to date.');
    } else {
        console.log(`Migrated ${result.changed.length} example flow(s):`);
        for (const [page, files] of Object.entries(result.report)) {
            console.log(`\n${page}`);
            for (const file of files) console.log(`  examples/${file}`);
        }
    }
    return 0;
}

if (
    process.argv[1] &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
    process.exitCode = main(process.argv.slice(2));
}
