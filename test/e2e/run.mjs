// Runs the editor e2e suite once per supported Node-RED version.
// Extra arguments go to `playwright test`.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const cli = require.resolve('@playwright/test/cli');
const config = path.join(import.meta.dirname, 'playwright.config.ts');

let failed = false;
// `node-red-3` is an alias of the minimum supported version, 3.1.1
for (const pkg of ['node-red-3', 'node-red']) {
    console.log(
        `\nEditor e2e: ${pkg} ${require(`${pkg}/package.json`).version}`,
    );
    const { status } = spawnSync(
        process.execPath,
        [cli, 'test', '-c', config, ...process.argv.slice(2)],
        { stdio: 'inherit', env: { ...process.env, E2E_NODE_RED: pkg } },
    );
    failed ||= status !== 0;
}
process.exitCode = failed ? 1 : 0;
