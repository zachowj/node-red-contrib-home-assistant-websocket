/**
 * Captures the docs screenshots listed in `manifest.ts`: each node's edit
 * dialog, from an example flow, in one Node-RED theme.
 *
 *   tsx scripts/docs-screenshots/run.ts <default|dark>
 *
 * `pnpm docs:screenshots` runs both themes (Node-RED can start only once per
 * process). Needs a fresh `pnpm build`. It is a script, not a test, and never
 * runs in CI. The e2e global setup is not reused: it loads the e2e fixtures
 * and the tray-check node, which the docs do not want.
 */
import { chromium } from '@playwright/test';
import { existsSync, readFileSync } from 'fs';
import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';

import { SERVER_ID } from '../../test/e2e/env';
import {
    loadEditor,
    openNode,
    publishComms,
    recordComms,
    subscribed,
} from '../../test/e2e/helpers/editor';
import { manifest, ScreenshotEntry } from './manifest';
import { buildDocsSeed, FlowNode } from './seed';

const ROOT_DIR = path.resolve(__dirname, '../..');
const EXAMPLES_DIR = path.join(ROOT_DIR, 'examples');
const IMAGES_DIR = path.join(ROOT_DIR, 'docs/images');
/** Theme name -> the Node-RED theme plugin and the file suffix. */
const THEMES = {
    default: { plugin: undefined, suffix: '' },
    dark: { plugin: 'dark-modern', suffix: '-dark' },
} as const;
type ThemeName = keyof typeof THEMES;

const tabId = (entry: ScreenshotEntry) => `docs-tab-${entry.name}`;

function readFlow(entry: ScreenshotEntry): FlowNode[] {
    const flow = JSON.parse(
        readFileSync(path.join(EXAMPLES_DIR, entry.flow), 'utf-8'),
    );
    return Array.isArray(flow) ? flow : [flow];
}

/** Each example on its own tab, with every server pointing at the one config node. */
function buildFlows(): FlowNode[] {
    const flows: FlowNode[] = [
        {
            id: SERVER_ID,
            type: 'server',
            name: 'Home Assistant',
            version: 6,
        },
    ];
    for (const entry of manifest) {
        flows.push({ id: tabId(entry), type: 'tab', label: entry.name });
        for (const node of readFlow(entry)) {
            if (node.type === 'tab' || node.type === 'subflow') continue;
            flows.push({
                ...node,
                z: tabId(entry),
                ...(node.server ? { server: SERVER_ID } : {}),
            });
        }
    }
    return flows;
}

async function startNodeRed(theme: ThemeName) {
    if (!existsSync(path.join(ROOT_DIR, 'dist/index.js'))) {
        throw new Error('dist/ is missing: run `pnpm build` first');
    }
    const userDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ha-ws-docs-'));
    const nodesDir = path.join(userDir, 'docs-nodes');
    await fs.mkdir(nodesDir);
    // Load this repo as an installed package, so Node-RED serves dist/
    await fs.symlink(
        ROOT_DIR,
        path.join(nodesDir, 'node-red-contrib-home-assistant-websocket'),
        'junction',
    );
    await fs.symlink(
        path.join(
            ROOT_DIR,
            'node_modules/@node-red-contrib-themes/theme-collection',
        ),
        path.join(nodesDir, 'theme-collection'),
        'junction',
    );
    await fs.writeFile(
        path.join(userDir, 'flows.json'),
        JSON.stringify(buildFlows()),
    );
    // There is no Home Assistant: the server points at a closed port
    await fs.writeFile(
        path.join(userDir, 'flows_cred.json'),
        JSON.stringify({
            [SERVER_ID]: { host: 'http://127.0.0.1:9', access_token: 'docs' },
        }),
    );

    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded after the user dir is set up
    const RED = require('node-red');
    const server = http.createServer();
    RED.init(server, {
        userDir,
        nodesDir,
        flowFile: 'flows.json',
        credentialSecret: false,
        httpAdminRoot: '/',
        httpNodeRoot: '/api',
        editorTheme: {
            tours: false,
            projects: { enabled: false },
            ...(THEMES[theme].plugin ? { theme: THEMES[theme].plugin } : {}),
        },
        telemetry: { enabled: false },
        logging: { console: { level: 'fatal' } },
    });
    server.on('request', RED.httpAdmin);
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );
    await RED.start();
    const { port } = server.address() as { port: number };

    return {
        url: `http://127.0.0.1:${port}`,
        async stop() {
            await RED.stop();
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
            await fs.rm(userDir, { recursive: true, force: true });
        },
    };
}

async function main(theme: ThemeName) {
    const node = await startNodeRed(theme);
    process.env.E2E_BASE_URL = node.url;
    const browser = await chromium.launch();
    try {
        for (const entry of manifest) {
            const page = await browser.newPage({
                // Tall enough that the whole dialog is in view
                viewport: { width: 1280, height: 2400 },
            });
            await recordComms(page);
            await loadEditor(page);
            const seed = buildDocsSeed(readFlow(entry), entry.names);
            await subscribed(page, Object.keys(seed));
            await publishComms(page, seed);
            await openNode(page, entry.node);
            // Node-RED's own pop-ups would cover the top of the dialog
            await page.addStyleTag({
                content: '#red-ui-notifications { display: none !important; }',
            });

            const { target } = entry;
            if (target.kind === 'tab') {
                await page
                    .locator('.red-ui-tabs li', { hasText: target.tab })
                    .first()
                    .click();
            } else if (target.kind === 'scroll') {
                await page
                    .locator('.red-ui-tray-body-wrapper')
                    .evaluate((el, top) => (el.scrollTop = top), target.top);
            }
            const file = path.join(
                IMAGES_DIR,
                `${entry.name}${THEMES[theme].suffix}.png`,
            );
            // The viewport is taller than the form: crop to its content, with
            // a margin where the form sits right at the tray's edge
            const clip = await page.locator('#dialog-form').evaluate((el) => {
                const pad = 8;
                const form = el.getBoundingClientRect();
                // Hidden children have empty rects at the page origin
                const bottom = Math.max(
                    ...[...el.children]
                        .map((child) => child.getBoundingClientRect())
                        .filter((rect) => rect.width > 0 && rect.height > 0)
                        .map((rect) => rect.bottom),
                );
                return {
                    x: form.x - pad,
                    y: form.y - pad,
                    width: form.width + 2 * pad,
                    height: Math.ceil(bottom - form.y) + 2 * pad,
                };
            });
            await page.screenshot({ path: file, clip });
            console.log(path.relative(ROOT_DIR, file));
            await page.close();
        }
    } finally {
        await browser.close();
        await node.stop();
    }
}

const theme = process.argv[2] as ThemeName;
if (!(theme in THEMES)) {
    console.error('usage: run.ts <default|dark>');
    process.exit(2);
}
main(theme).then(
    () => process.exit(0),
    (error) => {
        console.error(error);
        process.exit(1);
    },
);
