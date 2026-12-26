import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import esbuild from 'esbuild';

const PACKAGE = 'node-red-contrib-home-assistant-websocket';
const LIBRARY = 'home-assistant-js-websocket';
const SOURCES = ['src', 'packages/migrations', 'package.json'];

// Node-RED loads the default export. The connections let node-red.ts read the
// client's states without a node or a listener, which would add to the load.
const ENTRY = `
import { homeAssistantConnections } from './src/homeAssistant';
export { default } from './src/index';
globalThis.homeAssistantConnections = homeAssistantConnections;
`;

/** A git ref, `pr/<number>` or `.`, built so that Node-RED can load it. */
export type PreparedRef = {
    label: string;
    libraryVersion: string;
    dir: string;
    nodesDir: string;
};

/** The library version a lockfile installs. */
export function lockedLibraryVersion(lockfile: string): string | undefined {
    return new RegExp(`^ {2}${LIBRARY}@([^:(]+)`, 'm').exec(lockfile)?.[1];
}

const readJson = (file: string) => JSON.parse(readFileSync(file, 'utf8'));

/** Copies a ref's sources to `source`; returns its label and lockfile. */
function checkOut(ref: string, rootDir: string, source: string) {
    if (ref === '.') {
        for (const file of SOURCES) {
            cpSync(path.join(rootDir, file), path.join(source, file), {
                recursive: true,
                filter: (from) => path.basename(from) !== 'node_modules',
            });
        }
        return {
            label: 'working tree',
            lockfile: readFileSync(
                path.join(rootDir, 'pnpm-lock.yaml'),
                'utf8',
            ),
        };
    }

    const git = (...args: string[]) =>
        execFileSync('git', args, {
            cwd: rootDir,
            encoding: 'utf8',
            maxBuffer: 2 ** 28,
        });
    const pull = /^pr\/(\d+)$/.exec(ref)?.[1];
    if (pull) git('fetch', '--quiet', 'origin', `refs/pull/${pull}/head`);
    const commit = git(
        'rev-parse',
        '--verify',
        `${pull ? 'FETCH_HEAD' : ref}^{commit}`,
    ).trim();
    // Releases up to 0.89.1 have no migrations package
    const present = git('ls-tree', '--name-only', commit, ...SOURCES)
        .trim()
        .split('\n');
    const archive = `${source}.tar`;
    git('archive', '-o', archive, commit, ...present);
    execFileSync('tar', ['-xf', archive, '-C', source]);
    return {
        label: `${ref} (${commit.slice(0, 8)})`,
        lockfile: git('show', `${commit}:pnpm-lock.yaml`),
    };
}

function installLibrary(version: string, dir: string, packageDir: string) {
    const libraryDir = path.join(packageDir, 'node_modules', LIBRARY);
    mkdirSync(libraryDir, { recursive: true });
    // npm, because `pnpm pack` can't download a published package
    const [{ filename }] = JSON.parse(
        execFileSync(
            'npm',
            ['pack', `${LIBRARY}@${version}`, '--json', '--silent'],
            { cwd: dir, encoding: 'utf8' },
        ),
    );
    execFileSync('tar', [
        '-xzf',
        path.join(dir, filename),
        '-C',
        libraryDir,
        '--strip-components=1',
    ]);
}

/**
 * Builds a ref's server code as a package in `dir`. It uses the library
 * version in the ref's lockfile, and this checkout's other dependencies.
 */
export async function prepare(
    ref: string,
    rootDir: string,
    dir: string,
): Promise<PreparedRef> {
    const source = path.join(dir, 'source');
    const nodesDir = path.join(dir, 'nodes');
    const packageDir = path.join(nodesDir, PACKAGE);
    mkdirSync(source, { recursive: true });
    mkdirSync(packageDir, { recursive: true });

    const { label, lockfile } = checkOut(ref, rootDir, source);
    const manifest = readJson(path.join(source, 'package.json'));
    await esbuild.build({
        stdin: { contents: ENTRY, resolveDir: source, loader: 'ts' },
        outfile: path.join(packageDir, 'dist/index.js'),
        bundle: true,
        format: 'cjs',
        platform: 'node',
        external: Object.keys(manifest.dependencies),
        alias: {
            '@ha-websocket/migrations': path.join(
                source,
                'packages/migrations/src/index.ts',
            ),
        },
        logLevel: 'error',
    });
    writeFileSync(
        path.join(packageDir, 'package.json'),
        JSON.stringify({
            name: PACKAGE,
            version: manifest.version,
            'node-red': { nodes: { all: 'dist/index.js' } },
        }),
    );

    const installed: string = readJson(
        path.join(rootDir, 'node_modules', LIBRARY, 'package.json'),
    ).version;
    const libraryVersion = lockedLibraryVersion(lockfile) ?? installed;
    if (libraryVersion !== installed) {
        installLibrary(libraryVersion, dir, packageDir);
    }

    return { label, libraryVersion, dir, nodesDir };
}
