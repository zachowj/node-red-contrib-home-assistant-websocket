import * as esbuild from 'esbuild';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';

import { NODE_RED_PACKAGE, SERVER_ID } from './env';

const ROOT_DIR = path.resolve(__dirname, '../..');
const FIXTURES_DIR = path.join(__dirname, 'fixtures');
const TRAY_CHECK_DIR = path.join(__dirname, 'tray-check');

/**
 * Merges every `fixtures/*.json` into one flow file. Fixtures may repeat a node
 * (the server config node) as long as the copies are identical.
 */
async function readFixtureFlows(): Promise<unknown[]> {
    const nodes = new Map<string, string>();
    const files = (await fs.readdir(FIXTURES_DIR)).filter((file) =>
        file.endsWith('.json'),
    );
    for (const file of files.sort()) {
        const flow = JSON.parse(
            await fs.readFile(path.join(FIXTURES_DIR, file), 'utf-8'),
        );
        for (const node of flow) {
            const json = JSON.stringify(node);
            if (nodes.has(node.id) && nodes.get(node.id) !== json) {
                throw new Error(
                    `${file}: node id "${node.id}" is already used by a different node`,
                );
            }
            nodes.set(node.id, json);
        }
    }
    return Array.from(nodes.values(), (json) => JSON.parse(json));
}

/**
 * Writes the test-only tray-check node package: its editor script is bundled
 * with the same tsconfig as the real editor, then appended to its HTML.
 */
async function buildTrayCheckNode(outDir: string): Promise<void> {
    await fs.mkdir(outDir, { recursive: true });
    for (const file of ['package.json', 'tray-check.js']) {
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

export default async function globalSetup() {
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
        JSON.stringify(await readFixtureFlows()),
    );
    // There is no fake Home Assistant: the server points at a closed port
    await fs.writeFile(
        path.join(userDir, 'flows_cred.json'),
        JSON.stringify({
            [SERVER_ID]: {
                host: 'http://127.0.0.1:9',
                access_token: 'e2e-token',
            },
        }),
    );

    // eslint-disable-next-line @typescript-eslint/no-require-imports -- the version is picked at run time
    const RED = require(NODE_RED_PACKAGE);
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
    // Node-RED 3 and 5 both expose the admin app as an express app
    server.on('request', RED.httpAdmin);
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );
    await RED.start();

    const { port } = server.address() as { port: number };
    // Inherited by the test workers
    process.env.E2E_NODE_RED_VERSION = JSON.parse(
        await fs.readFile(
            require.resolve(`${NODE_RED_PACKAGE}/package.json`),
            'utf-8',
        ),
    ).version;
    process.env.E2E_BASE_URL = `http://127.0.0.1:${port}`;

    return async () => {
        await RED.stop();
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
        await fs.rm(userDir, { recursive: true, force: true });
    };
}
