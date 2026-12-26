import { type ChildProcess, fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';

import { entityId, FakeHomeAssistant } from './home-assistant';
import type { NodeRedOptions, Request } from './node-red';
import type { PreparedRef } from './prepare';
import { type ProfileSummary, summarizeProfile } from './profile';

/** How many of the entities change, in turn; the others only fill the map. */
export const CHANGING_ENTITIES = 100;
const START_TIMEOUT_MS = 15000;
const WARM_UP_SECONDS = 1;

export type Load = { entities: number; rate: number; seconds: number };
export type RunResult = ProfileSummary & { cpu: number };

type Ask = <Reply = void>(request: Request) => Promise<Reply>;

const asker =
    (nodeRed: ChildProcess): Ask =>
    async (request) => {
        const reply = once(nodeRed, 'message');
        // `measure` reports a stopped Node-RED, so ignore a failed send
        nodeRed.send(request, () => {});
        const [{ value }] = await reply;
        return value;
    };

/**
 * A ref that drops or batches entity updates would look fast, so check that
 * every update arrives, first without a listener for the full state map, then
 * with one. Runs after the measurements, because a listener adds to the load.
 */
async function checkEntityUpdates(
    homeAssistant: FakeHomeAssistant,
    ask: Ask,
    globalContext: boolean,
) {
    const id = entityId(0);
    for (const state of ['check 1', 'check 2', 'check 3']) {
        homeAssistant.updateEntity(0, [state]);
        await homeAssistant.drained();
        const read = await ask<{ client?: string; context?: string }>({
            type: 'read',
            entityId: id,
        });
        if (read.client !== state) {
            throw new Error(
                `the client has "${read.client}" after an update to "${state}"`,
            );
        }
        if (globalContext && read.context !== state) {
            throw new Error(
                `global context has "${read.context}" after an update to "${state}"`,
            );
        }
    }

    const states = Array.from({ length: 20 }, (_, index) => `rapid ${index}`);
    await ask({ type: 'watch', entityId: id });
    homeAssistant.updateEntity(0, states);
    await homeAssistant.drained();
    const watched = await ask<string[]>({ type: 'watched' });
    if (watched.join() !== states.join()) {
        throw new Error(
            `listeners got ${watched.length} of ${states.length} rapid updates, or got them out of order`,
        );
    }
}

/** One Node-RED run: CPU without the profiler, then a profile. */
async function measureRun(
    homeAssistant: FakeHomeAssistant,
    nodeRed: ChildProcess,
    globalContext: boolean,
    { entities, rate, seconds }: Load,
): Promise<number> {
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (!homeAssistant.isSubscribed) {
        if (Date.now() > deadline) {
            throw new Error('Node-RED did not connect');
        }
        await delay(100);
    }

    const changing = Math.min(CHANGING_ENTITIES, entities);
    let sent = 0;
    const sendFor = async (duration: number) => {
        const start = performance.now();
        const first = sent;
        const count = Math.round(duration * rate);
        while (sent - first < count) {
            const due = ((performance.now() - start) / 1000) * rate;
            while (sent - first < Math.min(due, count)) {
                homeAssistant.change(sent % changing, ++sent);
            }
            await delay(5);
        }
        await homeAssistant.drained();
    };
    const ask = asker(nodeRed);

    // Let startup work and compilation settle before measuring
    await sendFor(WARM_UP_SECONDS);
    // The profiler uses CPU too, so it gets a window of its own
    await ask({ type: 'startCpu' });
    await sendFor(seconds);
    const cpu = await ask<number>({ type: 'stopCpu' });
    await ask({ type: 'startProfile' });
    await sendFor(seconds);
    await ask({ type: 'stopProfile' });

    // The events: state node watches the first entity
    const expected = Math.ceil(sent / changing);
    const messages = await ask<number>({ type: 'messages' });
    if (messages !== expected) {
        throw new Error(
            `the events: state node sent ${messages} messages for ${expected} changes`,
        );
    }
    await checkEntityUpdates(homeAssistant, ask, globalContext);
    return cpu;
}

/** Starts Node-RED with a ref's code and measures it under the load. */
export async function measure(
    prepared: PreparedRef,
    globalContext: boolean,
    load: Load,
    profilePath: string,
    nodeRedScript: string,
): Promise<RunResult> {
    const homeAssistant = await FakeHomeAssistant.start(load.entities);
    const userDir = mkdtempSync(path.join(prepared.dir, 'user-'));
    const options: NodeRedOptions = {
        userDir,
        nodesDir: prepared.nodesDir,
        host: homeAssistant.url,
        globalContext,
        profilePath,
    };
    const nodeRed = fork(nodeRedScript, [JSON.stringify(options)], {
        cwd: userDir,
    });

    const stopped = once(nodeRed, 'exit').then(([code, signal]) => {
        throw new Error(`Node-RED stopped (${signal ?? `exit code ${code}`})`);
    });

    try {
        const cpu = await Promise.race([
            measureRun(homeAssistant, nodeRed, globalContext, load),
            stopped,
        ]);
        const profile = JSON.parse(readFileSync(profilePath, 'utf8'));
        return { cpu, ...summarizeProfile(profile) };
    } catch (error) {
        throw new Error(`${prepared.label}: ${(error as Error).message}`, {
            cause: error,
        });
    } finally {
        homeAssistant.close();
        if (nodeRed.exitCode === null && nodeRed.signalCode === null) {
            const exit = once(nodeRed, 'exit');
            nodeRed.kill('SIGKILL');
            await exit;
        }
    }
}
