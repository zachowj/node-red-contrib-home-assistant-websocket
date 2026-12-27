/* eslint-disable vitest/expect-expect, vitest/valid-title */
/*
 * State-map benchmarks (`pnpm bench:states`).
 *
 * The first group compares isolated models of the state update/getter
 * algorithms (see ./state-map.ts): deep-clone on read (before 94b9a43),
 * copy on write (after 94b9a43), and the current lazy snapshot. They are not
 * complete historical versions of the application.
 *
 * The last case exercises the real Websocket event handler without listeners.
 * It compiles a temporary bundle and loads it with Node to avoid Vitest's
 * module-runner getter overhead; the bundle is removed afterwards.
 *
 * Neither group includes network traffic, Node-RED flows, output cloning, or
 * the Home Assistant library's entity subscription updates. Results depend on
 * entity contents, read frequency, runtime and hardware; do not treat them as
 * production latency or fixed thresholds. Vitest reports time per operation
 * (the workload in each name), not per event.
 *
 * Subscription maps can be shared with global context, so event updates must
 * never mutate them; the lazy model stages updates separately like Websocket.
 */
import { build } from 'esbuild';
import { EventEmitter } from 'events';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { HassEvent } from 'home-assistant-js-websocket';
import { createRequire } from 'module';
import { join } from 'path';
import { it } from 'vitest';

import { dependencies } from '../../package.json';
import type Websocket from '../../src/homeAssistant/Websocket';
import type { WebsocketConfig } from '../../src/homeAssistant/Websocket';
import {
    AfterCommit,
    BeforeCommit,
    LazySnapshot,
    makeState,
    makeStates,
    StateMap,
} from './state-map';

const entityCount = 3400;
const burstSize = 100;
const updates = Array.from({ length: burstSize }, (_, index) =>
    makeState(index, '1'),
);
const events: HassEvent[] = updates.map((state) => ({
    event_type: 'state_changed',
    data: { entity_id: state.entity_id, new_state: state },
    origin: 'LOCAL',
    time_fired: state.last_updated,
    context: state.context,
}));

const implementations = [
    ['before 94b9a43 (deep-clone on read)', BeforeCommit],
    ['after 94b9a43 (copy on write)', AfterCommit],
    ['lazy snapshot model', LazySnapshot],
] as const;

const workloads: [string, (states: StateMap) => void][] = [
    [
        '100 updates, no reads',
        (states) => {
            for (const state of updates) states.update(state);
        },
    ],
    [
        '100 updates, single-entity read after each',
        (states) => {
            for (const state of updates) {
                states.update(state);
                states.getState(state.entity_id);
            }
        },
    ],
    [
        '100 updates, one whole-map read at end',
        (states) => {
            for (const state of updates) states.update(state);
            states.getStates();
        },
    ],
    [
        '100 updates, whole-map read after each',
        (states) => {
            for (const state of updates) {
                states.update(state);
                states.getStates();
            }
        },
    ],
    [
        'one update, 100 whole-map reads',
        (states) => {
            states.update(updates[0]);
            for (let index = 0; index < burstSize; index++) states.getStates();
        },
    ],
];

for (const [workload, run] of workloads) {
    it(`${entityCount} entities: ${workload}`, async ({ bench }) => {
        const registrations = implementations.map(([name, Implementation]) => {
            const states = new Implementation(makeStates(entityCount));
            return bench(name, () => run(states));
        });
        await bench.compare(...registrations, {
            time: 200,
            iterations: 20,
            warmupTime: 100,
            warmupIterations: 2,
        });
    }, 120000);
}

it(`${entityCount} entities: current Websocket event handler`, async ({
    bench,
}) => {
    const result = await build({
        entryPoints: ['src/homeAssistant/Websocket.ts'],
        bundle: true,
        format: 'cjs',
        platform: 'node',
        // Not `packages: 'external'`: Node can't load the workspace packages'
        // TypeScript, so they go into the bundle
        external: Object.keys(dependencies),
        write: false,
    });
    const directory = await mkdtemp(
        join(process.cwd(), 'node_modules/.states-bench-'),
    );
    const bundlePath = join(directory, 'websocket.cjs');

    try {
        await writeFile(bundlePath, result.outputFiles[0].contents);
        const require = createRequire(join(process.cwd(), 'package.json'));
        const WebsocketClass: typeof Websocket = require(bundlePath).default;
        const makeWebsocket = () => {
            const websocket = new WebsocketClass(
                {} as WebsocketConfig,
                new EventEmitter(),
            );
            websocket.onEntityStates(
                new Map(Object.entries(makeStates(entityCount))),
                { replace: true, changed: new Map() },
            );
            return websocket;
        };
        const writeOnly = makeWebsocket();
        const readAtEnd = makeWebsocket();
        const readEach = makeWebsocket();

        await bench.compare(
            bench('100 events, no reads', () => {
                for (const event of events) writeOnly.onClientEvents(event);
            }),
            bench('100 events, one whole-map read at end', () => {
                for (const event of events) readAtEnd.onClientEvents(event);
                readAtEnd.getStates();
            }),
            bench('100 events, whole-map read after each', () => {
                for (const event of events) {
                    readEach.onClientEvents(event);
                    readEach.getStates();
                }
            }),
            { time: 200, iterations: 20, warmupTime: 100, warmupIterations: 2 },
        );
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
}, 120000);
