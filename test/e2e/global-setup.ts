import { execFileSync } from 'child_process';
import * as esbuild from 'esbuild';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';

import browserLock from '../helpers/browserLock';
import { SERVER_ID } from './env';
import { readFixtures } from './fixtures';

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

async function startNodeRed() {
    if (!existsSync(path.join(ROOT_DIR, 'dist/index.js'))) {
        throw new Error('dist/ is missing: run `pnpm build` first');
    }

    const userDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ha-ws-e2e-'));
    const nodesDir = path.join(userDir, 'e2e-nodes');
    await buildTrayCheckNode(path.join(nodesDir, 'e2e-tray-check'));
    // Load this repo as an installed package, so Node-RED serves dist/
    await fs.symlink(
        ROOT_DIR,
        path.join(nodesDir, 'node-red-contrib-home-assistant-websocket'),
        'junction',
    );
    await fs.writeFile(
        path.join(userDir, 'flows.json'),
        JSON.stringify(readFixtures()),
    );
    // There is no fake Home Assistant: the server points at a closed port
    await fs.writeFile(
        path.join(userDir, 'flows_cred.json'),
        JSON.stringify({
            [SERVER_ID]: {
                host: 'http://127.0.0.1:9',
                access_token: 'e2e-token',
            },
            'config-server-round-trip': {
                host: 'http://round-trip-home-assistant:8123',
                access_token: 'e2e-config-token',
            },
        }),
    );

    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after the user dir is set up
    const RED = require('node-red');
    const server = http.createServer();
    const settings = {
        userDir,
        nodesDir,
        flowFile: 'flows.json',
        credentialSecret: false,
        httpAdminRoot: '/',
        httpNodeRoot: '/api',
        editorTheme: { tours: false, projects: { enabled: false } },
        telemetry: { enabled: false },
        logging: { console: { level: 'fatal' } },
    };
    RED.init(server, settings);
    // Node-RED exposes the admin app as an express app
    server.on('request', RED.httpAdmin);
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );
    await RED.start();

    const { port } = server.address() as { port: number };
    // Inherited by the test workers
    process.env.E2E_BASE_URL = `http://127.0.0.1:${port}`;

    return async () => {
        await RED.stop();
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
        await fs.rm(userDir, { recursive: true, force: true });
    };
}

export default async function globalSetup() {
    const release = await browserLock();
    try {
        // `pnpm tray-shot` builds here, holding the lock: a build before it
        // would rewrite dist/ under the run it waits for
        if (process.env.TRAY_SHOT) {
            execFileSync(process.execPath, ['build.mjs', 'build'], {
                cwd: ROOT_DIR,
                stdio: 'inherit',
            });
        }
        const stop = await startNodeRed();
        return async () => {
            await stop();
            await release();
        };
    } catch (err) {
        await release();
        throw err;
    }
}
