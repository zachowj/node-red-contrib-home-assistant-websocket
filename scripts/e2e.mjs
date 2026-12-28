// `pnpm test:e2e`. Runs the editor e2e suite here. Anyone who opts in gets a
// second machine for when this one already has a browser suite running:
//
//   git config e2e.remote <ssh host>
//
// E2E_REMOTE=<host> always runs there; E2E_REMOTE=off never does.
//
// The host needs rsync, flock, and Docker that the ssh user can run without
// sudo. It gets a copy of the working tree (without ignored files), installs,
// builds and tests it in the Playwright image, and sends test-results/ back.
// One run at a time on the host; others wait.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));
const CONFIG = 'test/e2e/playwright.config.ts';
const BASE_DIR = 'ha-ws-e2e'; // under the remote user's home
const REMOTE_WORKERS = 6;
// test/helpers/browserLock.ts
const LOCK_PORT = 21847;
const LOCK_GREETING = 'ha-ws-browser-tests';

function configuredHost() {
    try {
        return execFileSync('git', ['config', '--get', 'e2e.remote'], {
            cwd: ROOT_DIR,
            encoding: 'utf-8',
        }).trim();
    } catch {
        return '';
    }
}

const quote = (value) => `'${value.replaceAll("'", `'\\''`)}'`;

let child;
function run(command, args, env = process.env) {
    return new Promise((resolve, reject) => {
        child = spawn(command, args, {
            cwd: ROOT_DIR,
            env,
            stdio: 'inherit',
        });
        child.on('error', reject);
        child.on('exit', (code) => resolve(code ?? 1));
    });
}

async function mustRun(command, args) {
    const code = await run(command, args);
    if (code !== 0) throw new Error(`${command} exited with ${code}`);
}

async function runRemote(host, args) {
    const id = `run-${Date.now()}-${process.pid}`;
    const runDir = `${BASE_DIR}/runs/${id}`;
    const { version } = require('@playwright/test/package.json');
    const { packageManager } = JSON.parse(
        readFileSync(`${ROOT_DIR}/package.json`, 'utf-8'),
    );
    const pnpm = `npx -y ${packageManager.split('+')[0]}`;

    const hasWorkers = args.some((arg) => /^(--workers|-j)/.test(arg));
    const playwrightArgs = [
        ...(hasWorkers ? [] : [`--workers=${REMOTE_WORKERS}`]),
        ...args.filter(Boolean),
    ];
    const inContainer = [
        `${pnpm} install --frozen-lockfile --store-dir /e2e/cache/pnpm-store --reporter=silent`,
        'node build.mjs build',
        `node_modules/.bin/playwright test -c ${CONFIG} ${playwrightArgs.map(quote).join(' ')}`,
    ].join(' && ');
    const docker = [
        `docker run --rm --init --ipc=host --name ${id}`,
        '--user "$(id -u):$(id -g)" -e HOME=/e2e/cache',
        '-e npm_config_update_notifier=false',
        `-v "$HOME/${BASE_DIR}:/e2e" -w /e2e/runs/${id}`,
        `mcr.microsoft.com/playwright:v${version}-noble`,
        `bash -c ${quote(inContainer)}`,
    ].join(' ');
    // A run that was stopped while it waited has no folder any more
    const locked = `test -d ${runDir} && ${docker}`;
    const remote = [
        `flock -n ${BASE_DIR}/lock true || echo "Waiting for another e2e run on ${host}"`,
        `flock ${BASE_DIR}/lock sh -c ${quote(locked)}`,
    ].join('; ');
    const cleanUp = `docker rm -f ${id} >/dev/null 2>&1; rm -rf ${runDir}`;

    const stop = () => {
        child?.kill();
        execFileSync('ssh', [host, cleanUp], { stdio: 'ignore' });
        process.exit(130);
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);

    console.log(`Running e2e on ${host}`);
    try {
        await mustRun('ssh', [host, `mkdir -p ${runDir} ${BASE_DIR}/cache`]);
        await mustRun('rsync', [
            '-az',
            '--exclude=/.git',
            '--exclude=/.scratch',
            '--filter=:- .gitignore',
            './',
            `${host}:${runDir}/`,
        ]);
        const code = await run('ssh', [host, remote]);
        rmSync(`${ROOT_DIR}/test-results/e2e`, {
            recursive: true,
            force: true,
        });
        // Fails when the run stopped before the tests, and left no results
        await run('ssh', [host, `test -d ${runDir}/test-results`]).then(
            (missing) =>
                missing ||
                run('rsync', [
                    '-az',
                    `${host}:${runDir}/test-results/`,
                    'test-results/',
                ]),
        );
        return code;
    } finally {
        await run('ssh', [host, cleanUp]);
    }
}

/** Takes this machine's browser lock, or gives `false` when it is taken. */
function takeLocalLock() {
    return new Promise((resolve, reject) => {
        const server = net.createServer((socket) => {
            socket.on('error', () => {});
            socket.write(
                `${LOCK_GREETING} ${process.pid} in ${process.cwd()}\n`,
            );
            // Waiting runs see the lock go when this process exits
            socket.unref();
        });
        server.on('error', (err) =>
            err.code === 'EADDRINUSE' ? resolve(false) : reject(err),
        );
        server.listen(LOCK_PORT, '127.0.0.1', () => {
            server.unref();
            resolve(true);
        });
    });
}

function runLocal(args, env = process.env) {
    const forward = (signal) => child?.kill(signal);
    process.once('SIGINT', forward);
    process.once('SIGTERM', forward);
    return run(
        process.execPath,
        [
            require.resolve('@playwright/test/cli'),
            'test',
            '-c',
            CONFIG,
            ...args,
        ],
        env,
    );
}

async function reachable(host) {
    const options = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5'];
    return (await run('ssh', [...options, host, 'true'])) === 0;
}

async function main(args) {
    const forced = process.env.E2E_REMOTE;
    if (forced === 'off') return runLocal(args);
    if (forced) return runRemote(forced, args);

    const host = configuredHost();
    if (!host || process.env.BROWSER_LOCK === 'off') return runLocal(args);
    // This process holds the lock, so Playwright must not wait for it
    if (await takeLocalLock()) {
        return runLocal(args, { ...process.env, BROWSER_LOCK: 'off' });
    }
    if (await reachable(host)) return runRemote(host, args);
    console.warn(`Cannot reach ${host}: waiting to run here`);
    return runLocal(args);
}

process.exitCode = await main(process.argv.slice(2));
