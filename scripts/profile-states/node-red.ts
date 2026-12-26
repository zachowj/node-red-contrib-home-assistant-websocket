// The process under test: Node-RED with one events: state node. measure.ts
// starts it with a `NodeRedOptions` argument and sends it `Request`s.
import type { EventEmitter } from 'node:events';
import { writeFileSync } from 'node:fs';
import http from 'node:http';
import { Session } from 'node:inspector/promises';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

import RED from 'node-red';

import { entityId } from './home-assistant';

export type NodeRedOptions = {
    userDir: string;
    nodesDir: string;
    host: string;
    globalContext: boolean;
    profilePath: string;
};

export type Request =
    | { type: 'startCpu' | 'stopCpu' | 'startProfile' | 'stopProfile' }
    | { type: 'messages' | 'watched' }
    | { type: 'read' | 'watch'; entityId: string };

type States = Record<string, { state: string } | undefined>;

/** The parts of the server code's HomeAssistant that every ref has. */
type HomeAssistant = {
    eventBus: EventEmitter;
    websocket: { getState(entityId: string): States[string] };
};

const SERVER_ID = 'ha-server';
const STATE_NODE_ID = 'state';

const flows = (globalContext: boolean) => [
    { id: 'flow', type: 'tab', label: 'Profile' },
    {
        id: SERVER_ID,
        type: 'server',
        name: 'Home Assistant',
        version: 6,
        addon: false,
        rejectUnauthorizedCerts: true,
        ha_boolean: ['on'],
        connectionDelay: false,
        cacheJson: true,
        heartbeat: false,
        heartbeatInterval: 30,
        enableGlobalContextStore: globalContext,
    },
    {
        id: STATE_NODE_ID,
        type: 'server-state-changed',
        z: 'flow',
        name: '',
        server: SERVER_ID,
        version: 7,
        outputs: 1,
        exposeAsEntityConfig: '',
        entities: { entity: [entityId(0)], substring: [], regex: [] },
        outputInitially: false,
        outputOnlyOnStateChange: true,
        for: '0',
        forType: 'num',
        forUnits: 'minutes',
        outputProperties: [
            {
                property: 'payload',
                propertyType: 'msg',
                value: '',
                valueType: 'entityState',
            },
        ],
        conditions: { condition: 'and', conditions: [] },
        wires: [['sink']],
    },
    { id: 'sink', type: 'junction', z: 'flow', wires: [[]] },
];

async function run(options: NodeRedOptions) {
    const { userDir, nodesDir, host, globalContext, profilePath } = options;
    writeFileSync(
        path.join(userDir, 'flows.json'),
        JSON.stringify(flows(globalContext)),
    );
    writeFileSync(
        path.join(userDir, 'flows_cred.json'),
        JSON.stringify({ [SERVER_ID]: { host, access_token: 'profile' } }),
    );
    const settings = {
        userDir,
        nodesDir,
        flowFile: 'flows.json',
        credentialSecret: false,
        disableEditor: true,
        httpAdminRoot: false,
        httpNodeRoot: false,
        telemetry: { enabled: false },
        logging: { console: { level: 'error' } },
    };
    RED.init(http.createServer(), settings as any);
    let messages = 0;
    RED.hooks.add('onSend.profile', (events) => {
        messages += events.filter(
            ({ source }: { source: { id: string } }) =>
                source.id === STATE_NODE_ID,
        ).length;
    });
    await RED.start();

    const session = new Session();
    session.connect();
    await session.post('Profiler.enable');

    // Set by the entry in prepare.ts
    const homeAssistant = (): HomeAssistant =>
        (globalThis as any).homeAssistantConnections.get(SERVER_ID);
    const contextStates = (): States | undefined =>
        (RED.nodes as any)
            .getNode(SERVER_ID)
            .context()
            .global.get('homeassistant')?.homeAssistant?.states;
    let cpu: NodeJS.CpuUsage;
    let time: number;
    const watched: (string | undefined)[] = [];

    const respond = async (request: Request): Promise<unknown> => {
        switch (request.type) {
            case 'startCpu':
                cpu = process.cpuUsage();
                time = performance.now();
                return;
            case 'stopCpu': {
                const { user, system } = process.cpuUsage(cpu);
                const elapsed = performance.now() - time;
                return ((user + system) / 1000 / elapsed) * 100;
            }
            case 'startProfile':
                await session.post('Profiler.start');
                return;
            case 'stopProfile': {
                const { profile } = await session.post('Profiler.stop');
                writeFileSync(profilePath, JSON.stringify(profile));
                return;
            }
            case 'messages':
                return messages;
            case 'read':
                return {
                    client: homeAssistant().websocket.getState(request.entityId)
                        ?.state,
                    context: contextStates()?.[request.entityId]?.state,
                };
            case 'watch':
                homeAssistant().eventBus.on(
                    'ha_client:states_updated',
                    (states: States) =>
                        watched.push(states[request.entityId]?.state),
                );
                return;
            case 'watched':
                return watched;
        }
    };
    process.on('message', async (request: Request) => {
        // `null`, because IPC drops undefined
        process.send!({ value: (await respond(request)) ?? null });
    });
}

await run(JSON.parse(process.argv[2]));
