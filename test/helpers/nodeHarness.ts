import { EventEmitter } from 'events';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { beforeAll, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { NodeEvent } from '../../src/common/events/Events';
import { RED } from '../../src/globals';
import { homeAssistantConnections } from '../../src/homeAssistant';
import HomeAssistant from '../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../src/homeAssistant/Http';
import WebsocketAPI, {
    ClientState,
    WebsocketConfig,
} from '../../src/homeAssistant/Websocket';
import configServerNode from '../../src/nodes/config-server';
import entityConfigNode from '../../src/nodes/entity-config';
import { setupControllerTestHarnessGlobals } from './controllerTestHarness';

export const SERVER_ID = 'server';

/**
 * A runtime node as Node-RED hands it to a node constructor: an event emitter
 * with the logging, status and context methods the nodes call.
 */
export class RuntimeNode extends EventEmitter {
    id = '';
    type = '';
    name = '';
    z = 'flow';
    config: any;
    credentials: Record<string, any> = {};
    wires: string[][] = [];
    log = vi.fn();
    debug = vi.fn();
    warn = vi.fn();
    error = vi.fn();
    send = vi.fn();
    status = vi.fn();

    #context = {
        flow: { get: vi.fn(), set: vi.fn() },
        global: { get: vi.fn(), set: vi.fn() },
        get: vi.fn(),
        set: vi.fn(),
    };

    context() {
        return this.#context;
    }
}

type NodeConstructor = (this: any, config: any) => void;

const registry = new Map<string, RuntimeNode>();

// Every node's messages, keyed by namespace (`ha-device.error...`)
const nodeLocales: Record<string, any> = Object.assign(
    {},
    ...readdirSync(join(process.cwd(), 'src/nodes'), {
        withFileTypes: true,
    })
        .filter((entry) => entry.isDirectory())
        .map((entry) => {
            try {
                return JSON.parse(
                    readFileSync(
                        join(
                            process.cwd(),
                            'src/nodes',
                            entry.name,
                            'locale.json',
                        ),
                        'utf8',
                    ),
                );
            } catch {
                return {};
            }
        }),
);

function translateNodeKey(
    key: string,
    params?: Record<string, unknown>,
): string | undefined {
    const template = key
        .split('.')
        .reduce<any>((acc, part) => acc?.[part], nodeLocales);
    if (typeof template !== 'string') return undefined;

    return Object.entries(params ?? {}).reduce(
        (message, [param, value]) =>
            message.split(`__${param}__`).join(String(value)),
        template,
    );
}

/**
 * Sets up RED, the storage service and a node registry that
 * `RED.nodes.getNode` reads from. Call once at the top of a test file.
 */
export function setupNodeHarnessGlobals() {
    setupControllerTestHarnessGlobals();
    beforeAll(() => {
        // Fall back to the nodes' own messages for keys the shared catalogs lack
        const translate = RED._.bind(RED);
        (RED as any)._ = (key: string, params?: Record<string, unknown>) => {
            const message = translate(key, params);
            return message === key
                ? (translateNodeKey(key, params) ?? key)
                : message;
        };
        (RED as any).nodes = {
            createNode: (node: RuntimeNode, config: any) => {
                node.id = config.id;
                node.type = config.type;
                node.name = config.name ?? '';
                node.z = config.z ?? 'flow';
                node.wires = config.wires ?? [];
            },
            getNode: (id: string) => registry.get(id),
        };
    });
}

/**
 * Runs a node constructor the way Node-RED does: on a fresh runtime node,
 * which is then registered so other nodes can look it up by id.
 */
export function buildNode(
    constructor: NodeConstructor,
    config: Record<string, any>,
    credentials?: Record<string, any>,
): RuntimeNode {
    const node = new RuntimeNode();
    if (credentials) node.credentials = credentials;
    constructor.call(node, { z: 'flow', ...config });
    registry.set(config.id, node);
    return node;
}

/**
 * Takes a node out of the registry, as if it had been deleted from the flow.
 */
export function removeNode(id: string) {
    registry.delete(id);
}

/**
 * Adds a server config node backed by a Home Assistant client with a real
 * WebsocketAPI that is connected, running and has its states loaded.
 */
export function createServer(
    states: Record<string, unknown> = {},
    serverConfig: Record<string, any> = {},
) {
    const eventBus = new EventEmitter();
    eventBus.setMaxListeners(0);
    const websocket = new WebsocketAPI({} as WebsocketConfig, eventBus);
    websocket.states = states as WebsocketAPI['states'];
    websocket.connectionState = ClientState.Connected;
    websocket.isHomeAssistantRunning = true;
    websocket.integrationVersion = '5.1.0';
    websocket.client = { haVersion: '2026.12.0' } as WebsocketAPI['client'];
    vi.spyOn(websocket, 'send').mockResolvedValue(undefined as never);
    vi.spyOn(websocket, 'subscribeEvents').mockResolvedValue();
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus,
    });
    homeAssistantConnections.set(SERVER_ID, homeAssistant);

    const server = buildNode(
        configServerNode,
        { id: SERVER_ID, type: 'server', ...serverConfig },
        { host: 'http://homeassistant.local:8123', access_token: 'token' },
    );

    return { eventBus, homeAssistant, server, websocket };
}

/**
 * A node's config from an editor e2e fixture (`test/e2e/fixtures/<file>.json`):
 * it is at the latest migration version and has every editor default.
 */
export function fixtureConfig(
    file: string,
    id: string,
    overrides: Record<string, any> = {},
): Record<string, any> {
    const flow = JSON.parse(
        readFileSync(
            join(process.cwd(), 'test/e2e/fixtures', `${file}.json`),
            'utf8',
        ),
    ) as Record<string, any>[];
    const config = flow.find((node) => node.id === id);
    if (!config) throw new Error(`No node ${id} in fixture ${file}`);
    return { ...config, ...overrides };
}

/**
 * Builds an entity config node from a fixture, pointed at the test server.
 */
export function createEntityConfig(
    file: string,
    id: string,
    overrides: Record<string, any> = {},
): RuntimeNode {
    return buildNode(
        entityConfigNode,
        fixtureConfig(file, id, { server: SERVER_ID, ...overrides }),
    );
}

/**
 * Closes every node built since the last call, as a redeploy would, and
 * clears the registry and the Home Assistant clients.
 */
export async function closeAllNodes() {
    const nodes = [...registry.values()].reverse();
    registry.clear();
    for (const node of nodes) {
        const listeners = node.listeners(NodeEvent.Close) as ((
            removed: boolean,
            done: () => void,
        ) => unknown)[];
        for (const listener of listeners) {
            await new Promise<void>((resolve) => {
                const result = listener.call(node, false, resolve);
                if (listener.length < 2) {
                    Promise.resolve(result).then(() => resolve());
                }
            });
        }
    }
    homeAssistantConnections.clear();
}
