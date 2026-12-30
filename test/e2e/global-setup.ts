import { execFileSync } from 'child_process';
import * as esbuild from 'esbuild';
import fs from 'fs/promises';
import path from 'path';

import browserLock from '../helpers/browserLock';
import { SERVER_ID } from './env';
import { readFixtures } from './fixtures';
import { startNodeRed } from './helpers/nodeRed';

const ROOT_DIR = path.resolve(__dirname, '../..');
const TRAY_CHECK_DIR = path.join(__dirname, 'tray-check');

/**
 * Writes the test-only tray-check node package: its editor script is bundled
 * with the same tsconfig as the real editor, then appended to its HTML.
 */
async function buildTrayCheckNode(outDir: string): Promise<void> {
    await fs.mkdir(path.join(outDir, 'locales/en-US'), { recursive: true });
    for (const file of [
        'package.json',
        'tray-check.js',
        'locales/en-US/tray-check.json',
    ]) {
        await fs.copyFile(
            path.join(TRAY_CHECK_DIR, file),
            path.join(outDir, file),
        );
    }
    const bundle = await esbuild.build({
        entryPoints: [path.join(TRAY_CHECK_DIR, 'editor.ts')],
        tsconfig: path.join(ROOT_DIR, 'tsconfig.editor.json'),
        bundle: true,
        format: 'iife',
        write: false,
        define: { 'process.env.NODE_ENV': '"production"' },
    });
    const html = await fs.readFile(
        path.join(TRAY_CHECK_DIR, 'tray-check.html'),
        'utf-8',
    );
    await fs.writeFile(
        path.join(outDir, 'tray-check.html'),
        `${html}\n<script type="text/javascript">${bundle.outputFiles[0].text}</script>\n`,
    );
}

async function startEditorNodeRed() {
    const stop = await startNodeRed({
        flows: readFixtures(),
        // There is no fake Home Assistant: the server points at a closed port
        credentials: {
            [SERVER_ID]: {
                host: 'http://127.0.0.1:9',
                access_token: 'e2e-token',
            },
            'config-server-round-trip': {
                host: 'http://round-trip-home-assistant:8123',
                access_token: 'e2e-config-token',
            },
        },
        addNodes: (nodesDir) =>
            buildTrayCheckNode(path.join(nodesDir, 'e2e-tray-check')),
    });
    // Inherited by the test workers
    process.env.E2E_BASE_URL = stop.url;

    return stop.stop;
}

export default async function globalSetup() {
    const release = await browserLock();
    try {
        // `pnpm tray-shot` and `pnpm ui-shot` build here, holding the lock: a build before it
        // would rewrite dist/ under the run it waits for
        if (process.env.TRAY_SHOT || process.env.UI_SHOT) {
            execFileSync(process.execPath, ['build.mjs', 'build'], {
                cwd: ROOT_DIR,
                stdio: 'inherit',
            });
        }
        const stop = await startEditorNodeRed();
        return async () => {
            await stop();
            await release();
        };
    } catch (err) {
        await release();
        throw err;
    }
}
