// Runs a package ref against an integration ref on a throwaway Home Assistant:
// each side released separately must keep working with the other.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { isDeepStrictEqual, parseArgs } from 'node:util';

import type { Connection } from 'home-assistant-js-websocket';

import { PINNED_IMAGE, pullImage, withContainer } from '../check-ha/container';
import { connect } from '../check-ha/home-assistant';
import { prepare } from '../profile-states/prepare';
import {
    EVENT_TYPE,
    flow,
    SENTENCE,
    SERVER_ID,
    SINKS,
    WEBHOOK_ID,
} from './flow';
import type { NodeRedOptions, Request } from './node-red';

const INTEGRATION_URL = 'https://github.com/zachowj/hass-node-red.git';
const TIMEOUT = 90_000;

const CONFIGURATION = `
api:
auth:
config:
http:
onboarding:
websocket_api:
conversation:
device_automation:
webhook:
demo:
`;

const USAGE = `Usage: pnpm check:wire [options]
  --package <ref|version>    package git ref, a published version (0.89.1, latest),
                             or "." for the working tree (default)
  --integration <dir|url>    hass-node-red repository (default: GitHub)
  --integration-ref <ref>    its git ref (default: main)`;

/** Writes a ref's custom_components to `dir`. */
function checkOutIntegration(repo: string, ref: string, dir: string) {
    const git = (cwd: string, ...args: string[]) =>
        execFileSync('git', args, {
            cwd,
            stdio: ['ignore', 'pipe', 'inherit'],
        });
    let source = repo;
    let commit = ref;
    if (/^[a-z]+:/.test(repo)) {
        source = path.join(dir, 'integration.git');
        git(dir, 'clone', '--quiet', '--bare', repo, source);
    }
    commit = git(source, 'rev-parse', '--verify', `${commit}^{commit}`)
        .toString()
        .trim();
    const archive = path.join(dir, 'integration.tar');
    git(source, 'archive', '-o', archive, commit, 'custom_components');
    execFileSync('tar', ['-xf', archive, '-C', dir]);
    return {
        components: path.join(dir, 'custom_components'),
        label: `${ref} (${commit.slice(0, 8)})`,
    };
}

/**
 * A published version from npm, as users run it, or a build of a git ref. Give
 * a release as its version: a build of an old tag doesn't work like the release.
 */
async function preparePackage(spec: string, rootDir: string, dir: string) {
    if (!/^(latest|\d+\.\d+\.\d+(-[\w.]+)?)$/.test(spec)) {
        return prepare(spec, rootDir, dir);
    }
    execFileSync(
        'npm',
        [
            'install',
            '--prefix',
            dir,
            '--no-audit',
            '--no-fund',
            '--silent',
            `node-red-contrib-home-assistant-websocket@${spec}`,
        ],
        { stdio: 'inherit' },
    );
    return {
        label: `${spec} (npm)`,
        nodesDir: path.join(dir, 'node_modules'),
    };
}

async function freePort(): Promise<number> {
    const server = createServer().listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as { port: number };
    server.close();
    return port;
}

/** Polls until `read` returns `expected`. */
async function expect<T>(what: string, read: () => Promise<T>, expected: T) {
    const deadline = Date.now() + TIMEOUT;
    let actual: unknown;
    while (Date.now() < deadline) {
        actual = await read().catch((e) => e.message);
        if (isDeepStrictEqual(actual, expected)) return;
        await sleep(500);
    }
    throw new Error(
        `${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
}

function homeAssistant(url: string, token: string) {
    const request = async (route: string, body?: unknown) => {
        const response = await fetch(`${url}${route}`, {
            method: body === undefined ? 'GET' : 'POST',
            headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json',
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        if (!response.ok) {
            throw new Error(`${route}: ${response.status}`);
        }
        const text = await response.text();
        return text ? JSON.parse(text) : undefined;
    };
    return {
        request,
        state: async (entityId: string) =>
            (await request(`/api/states/${entityId}`)).state as string,
        attribute: async (entityId: string, name: string) =>
            (await request(`/api/states/${entityId}`)).attributes[name],
        call: (domain: string, service: string, data: object) =>
            request(`/api/services/${domain}/${service}`, data),
    };
}

/** Adds the integration, and returns a `turned_on` trigger of a demo light. */
async function setUp(connection: Connection, url: string, token: string) {
    const api = homeAssistant(url, token);
    const { flow_id: flowId } = await api.request(
        '/api/config/config_entries/flow',
        { handler: 'nodered' },
    );
    await api.request(`/api/config/config_entries/flow/${flowId}`, {});

    const entities = await connection.sendMessagePromise<
        { entity_id: string; device_id: string | null }[]
    >({ type: 'config/entity_registry/list' });
    const light = entities.find(
        (e) => e.entity_id.startsWith('light.') && e.device_id,
    );
    if (!light) throw new Error('the demo has no light with a device');
    const triggers = await connection.sendMessagePromise<
        { type: string; device_id: string; domain: string }[]
    >({ type: 'device_automation/trigger/list', device_id: light.device_id });
    const trigger = triggers.find(
        (t) => t.domain === 'light' && t.type === 'turned_on',
    );
    if (!trigger) throw new Error('the light has no turned_on trigger');
    return { api, trigger, light: light.entity_id };
}

function nodeRed(script: string, options: NodeRedOptions) {
    const child = spawn(process.execPath, [script, JSON.stringify(options)], {
        stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    });
    // one exit listener for every request
    const exited = once(child, 'exit').then(() => {
        throw new Error('Node-RED stopped');
    });
    exited.catch(() => {});
    const ask = async (request: Request): Promise<any> => {
        const reply = once(child, 'message');
        child.send(request);
        const [{ value }] = (await Promise.race([reply, exited])) as [
            { value: unknown },
        ];
        return value;
    };
    return {
        inject: (id: string, msg: Record<string, unknown>) =>
            ask({ type: 'inject', id, msg }),
        received: (id: string): Promise<unknown[]> =>
            ask({ type: 'received', id }),
        stop: () => child.kill(),
    };
}

type HomeAssistant = ReturnType<typeof homeAssistant>;
type NodeRed = ReturnType<typeof nodeRed>;

/** Each event reaches its node once. */
async function checkEvents(api: HomeAssistant, red: NodeRed, light: string) {
    const events: [string, string, () => Promise<unknown>][] = [
        [
            'events node, switch on',
            SINKS.events,
            () => api.request(`/api/events/${EVENT_TYPE}`, {}),
        ],
        [
            'sentence node',
            SINKS.sentence,
            () =>
                api.request('/api/conversation/process', {
                    text: SENTENCE,
                    language: 'en',
                }),
        ],
        [
            'webhook node',
            SINKS.webhook,
            () => api.request(`/api/webhook/${WEBHOOK_ID}`, { a: 1 }),
        ],
        [
            'device trigger node',
            SINKS.device,
            async () => {
                await api.call('light', 'turn_off', { entity_id: light });
                await api.call('light', 'turn_on', { entity_id: light });
            },
        ],
    ];
    for (const [what, sink, fire] of events) {
        const before = (await red.received(sink)).length;
        const count = async () => (await red.received(sink)).length - before;
        // the node may not have subscribed yet
        await sleep(1000);
        await fire();
        await expect(what, count, 1);
        await sleep(1000);
        await expect(`${what}, once`, count, 1);
        console.log(`  ok ${what}`);
    }
}

async function checkValues(
    api: HomeAssistant,
    red: NodeRed,
    { sensor, number }: { sensor: number; number: number },
) {
    // until the entities are registered, the input fails or is lost
    await expect(
        'sensor state',
        async () => {
            await red.inject('sensor-node', { payload: sensor });
            return api.state('sensor.wire_sensor');
        },
        String(sensor),
    );
    await expect(
        'sensor attribute',
        () => api.attribute('sensor.wire_sensor', 'room'),
        'office',
    );
    console.log('  ok sensor with attributes');

    const heard = (await red.received(SINKS.number)).length;
    await api.call('number', 'set_value', {
        entity_id: 'number.wire_number',
        value: number,
    });
    await expect(
        'number Listen node',
        async () => (await red.received(SINKS.number)).slice(heard).map(Number),
        [number],
    );
    console.log('  ok number set from Home Assistant');
}

async function checkSwitch(api: HomeAssistant, red: NodeRed) {
    const entity = { entity_id: 'switch.wire_switch' };
    const state = () => api.state(entity.entity_id);
    await api.call('switch', 'turn_off', entity);
    await expect('switch off', state, 'off');
    const before = (await red.received(SINKS.events)).length;
    await api.request(`/api/events/${EVENT_TYPE}`, {});
    await sleep(1000);
    await expect(
        'events node, switch off',
        async () => (await red.received(SINKS.events)).length,
        before,
    );
    await api.call('switch', 'turn_on', entity);
    await expect('switch on', state, 'on');
    console.log("  ok exposed node's switch");
}

export async function main(
    argv: string[],
    {
        rootDir,
        workRoot,
        nodeRedScript,
    }: { rootDir: string; workRoot: string; nodeRedScript: string },
) {
    const { values } = parseArgs({
        // pnpm passes `--` on
        args: argv.filter((a) => a !== '--'),
        options: {
            package: { type: 'string', default: '.' },
            integration: { type: 'string', default: INTEGRATION_URL },
            'integration-ref': { type: 'string', default: 'main' },
            help: { type: 'boolean' },
        },
    });
    if (values.help) return console.log(USAGE);

    mkdirSync(workRoot, { recursive: true });
    // under node_modules, so that the build finds this checkout's dependencies
    const work = mkdtempSync(path.join(workRoot, 'run-'));
    try {
        const integration = checkOutIntegration(
            values.integration,
            values['integration-ref'],
            work,
        );
        const prepared = await preparePackage(
            values.package,
            rootDir,
            path.join(work, 'package'),
        );
        console.log(
            `package ${prepared.label}, integration ${integration.label}`,
        );
        await pullImage(PINNED_IMAGE, false);
        const port = await freePort();

        await withContainer(
            PINNED_IMAGE,
            CONFIGURATION,
            async (container) => {
                const connection = await connect(container);
                const token = await connection.sendMessagePromise<string>({
                    type: 'auth/long_lived_access_token',
                    client_name: 'check-wire',
                    lifespan: 1,
                });
                const { api, trigger, light } = await setUp(
                    connection,
                    container.url,
                    token,
                );
                connection.close();

                const userDir = path.join(work, 'user');
                mkdirSync(userDir);
                writeFileSync(
                    path.join(userDir, 'flows.json'),
                    JSON.stringify(flow(trigger)),
                );
                writeFileSync(
                    path.join(userDir, 'flows_cred.json'),
                    JSON.stringify({
                        [SERVER_ID]: {
                            host: container.url,
                            access_token: token,
                        },
                    }),
                );
                const red = nodeRed(nodeRedScript, {
                    userDir,
                    nodesDir: prepared.nodesDir,
                });
                try {
                    await checkValues(api, red, { sensor: 1, number: 11 });
                    await checkSwitch(api, red);
                    await checkEvents(api, red, light);

                    console.log('restarting Home Assistant');
                    await container.restart();
                    await expect(
                        'number after the restart',
                        async () =>
                            Number(await api.state('number.wire_number')),
                        11,
                    );
                    await expect(
                        'switch after the restart',
                        () => api.state('switch.wire_switch'),
                        'on',
                    );
                    await checkValues(api, red, { sensor: 2, number: 12 });
                    await checkSwitch(api, red);
                    await checkEvents(api, red, light);
                    await red.inject('number-get', {});
                    await expect(
                        'number Get node',
                        async () =>
                            Number(
                                (await red.received(SINKS.numberValue)).at(-1),
                            ),
                        12,
                    );
                    console.log('All checks passed.');
                } catch (error) {
                    console.error(await container.logs());
                    throw error;
                } finally {
                    red.stop();
                }
            },
            {
                port,
                copy: [{ from: integration.components, to: '/config/' }],
            },
        );
    } finally {
        rmSync(work, { recursive: true, force: true });
    }
}
