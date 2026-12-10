/* eslint-disable @vitest/expect-expect, @vitest/valid-title */
import { build } from 'esbuild';
import { EventEmitter } from 'events';
import { mkdtemp, rm, rmdir, writeFile } from 'fs/promises';
import { HassEvent } from 'home-assistant-js-websocket';
import { createRequire } from 'module';
import { join } from 'path';
import { it } from 'vitest';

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
        packages: 'external',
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
            websocket.onClientStates(makeStates(entityCount));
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
        await rm(bundlePath, { force: true });
        await rmdir(directory);
    }
}, 120000);
