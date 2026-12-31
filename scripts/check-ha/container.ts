import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { constants, tmpdir } from 'node:os';
import { join } from 'node:path';

const IMAGE_REPO = 'ghcr.io/home-assistant/home-assistant';
export const PINNED_IMAGE = `${IMAGE_REPO}:2026.12.3`;
/** The tag of the latest Home Assistant release. */
export const LATEST_IMAGE = `${IMAGE_REPO}:stable`;

/**
 * Runs `docker` and returns its output. Detached, so that Ctrl-C doesn't kill
 * a `create` or `rm` halfway and leave the container behind.
 */
function docker(
    args: string[],
    { show = false, input }: { show?: boolean; input?: string } = {},
): Promise<string> {
    return new Promise((resolve, reject) => {
        const child = spawn('docker', args, {
            detached: !show,
            stdio: [
                input === undefined ? 'ignore' : 'pipe',
                show ? 'inherit' : 'pipe',
                'pipe',
            ],
        });
        child.stdin?.end(input);
        let stdout = '';
        let stderr = '';
        child.stdout?.on('data', (chunk) => (stdout += chunk));
        child.stderr?.on('data', (chunk) => (stderr += chunk));
        child.on('error', reject);
        child.on('close', (code) => {
            if (code === 0) resolve(stdout.trim());
            else
                reject(new Error(`docker ${args[0]} failed: ${stderr.trim()}`));
        });
    });
}

/** `latest` always pulls; the pinned image is pulled only when missing. */
export async function pullImage(image: string, always: boolean) {
    if (!always) {
        const found = await docker(['image', 'inspect', image]).then(
            () => true,
            () => false,
        );
        if (found) return;
    }
    await docker(['pull', image], { show: true });
}

/**
 * Runs a Python script with the image's own Python, without a network, in a
 * container that removes itself.
 */
export function runPython(
    image: string,
    script: string,
    args: string[],
    input = '',
): Promise<string> {
    return docker(
        [
            'run',
            '--rm',
            '--interactive',
            '--network',
            'none',
            '--entrypoint',
            'python3',
            image,
            '-c',
            script,
            ...args,
        ],
        { input },
    );
}

export interface Container {
    /** Its web server, published on a random localhost port. */
    url: string;
    isRunning: () => Promise<boolean>;
    restart: () => Promise<unknown>;
    logs: () => Promise<string>;
}

/**
 * Creates a Home Assistant container of its own with `configuration`, runs
 * `use` against it and removes it, also when `use` fails or the check is
 * interrupted.
 *
 * `port` fixes the localhost port, which otherwise changes on a restart.
 * `copy` puts host files into the container before it starts.
 */
export async function withContainer<T>(
    image: string,
    configuration: string,
    use: (container: Container) => Promise<T>,
    {
        port,
        copy = [],
    }: { port?: number; copy?: { from: string; to: string }[] } = {},
): Promise<T> {
    const name = `ha-check-${randomBytes(4).toString('hex')}`;
    const remove = () => docker(['rm', '--force', '--volumes', name]);

    let created: Promise<unknown> = Promise.resolve();
    let interrupted = false;
    const onSignal = async (signal: 'SIGINT' | 'SIGTERM' | 'SIGHUP') => {
        // pnpm can pass a signal on a second time
        if (interrupted) return;
        interrupted = true;
        await created.catch(() => {});
        await remove().catch((e) => console.error(e.message));
        process.exit(128 + constants.signals[signal]);
    };
    const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
    signals.forEach((signal) => process.on(signal, onSignal));

    const dir = await mkdtemp(join(tmpdir(), 'ha-check-'));
    try {
        const file = join(dir, 'configuration.yaml');
        await writeFile(file, configuration);
        created = docker([
            'create',
            '--name',
            name,
            '--publish',
            `127.0.0.1:${port ?? ''}:8123`,
            // no name resolves, so a made-up account reaches nobody
            '--dns',
            '127.0.0.1',
            // an action that eats memory takes the container down, not the host
            '--memory',
            '3g',
            '--memory-swap',
            '3g',
            image,
        ]);
        await created;
        // copied, not mounted, so no root-owned files are left on the host
        await docker(['cp', file, `${name}:/config/configuration.yaml`]);
        for (const { from, to } of copy) {
            await docker(['cp', from, `${name}:${to}`]);
        }
        await docker(['start', name]);
        const address = await docker(['port', name, '8123/tcp']);
        return await use({
            url: `http://${address.split('\n')[0]}`,
            isRunning: async () =>
                (await docker([
                    'inspect',
                    '--format',
                    '{{.State.Running}}',
                    name,
                ])) === 'true',
            restart: () => docker(['restart', name]),
            logs: () => docker(['logs', '--tail', '40', name]),
        });
    } finally {
        await rm(dir, { recursive: true, force: true });
        await created.catch(() => {});
        // after an interrupt the handler removes it and ends the process
        if (!interrupted) {
            await remove().catch((e) => console.error(e.message));
            signals.forEach((signal) => process.off(signal, onSignal));
        }
    }
}
