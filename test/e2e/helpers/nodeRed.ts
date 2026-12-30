import { existsSync } from 'fs';
import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';

const ROOT_DIR = path.resolve(__dirname, '../../..');

export interface NodeRedOptions {
    flows: object[];
    /** By config node id */
    credentials?: Record<string, object>;
    /** Puts more node packages, for this run only, in `nodesDir` */
    addNodes?: (nodesDir: string) => Promise<void>;
}

/**
 * Starts a Node-RED that loads this package from `dist/`, in its own temporary
 * user dir. Node-RED keeps its state in the module, so a process runs only one.
 */
export async function startNodeRed({
    flows,
    credentials = {},
    addNodes,
}: NodeRedOptions) {
    if (!existsSync(path.join(ROOT_DIR, 'dist/index.js'))) {
        throw new Error('dist/ is missing: run `pnpm build` first');
    }

    const userDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ha-ws-e2e-'));
    const nodesDir = path.join(userDir, 'e2e-nodes');
    await fs.mkdir(nodesDir);
    await addNodes?.(nodesDir);
    // Load this repo as an installed package, so Node-RED serves dist/
    await fs.symlink(
        ROOT_DIR,
        path.join(nodesDir, 'node-red-contrib-home-assistant-websocket'),
        'junction',
    );
    await fs.writeFile(path.join(userDir, 'flows.json'), JSON.stringify(flows));
    await fs.writeFile(
        path.join(userDir, 'flows_cred.json'),
        JSON.stringify(credentials),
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

    return {
        url: `http://127.0.0.1:${port}`,
        stop: async () => {
            await RED.stop();
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
            await fs.rm(userDir, { recursive: true, force: true });
        },
    };
}
