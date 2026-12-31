import { expect, test } from '@playwright/test';

import { startNodeRed } from './helpers/nodeRed';

// What only a deploy does. The shared Node-RED is never deployed to, so these
// have their own.

const tab = (locked: boolean) => ({
    id: 'tab',
    type: 'tab',
    label: 'Flow',
    locked,
});
// The id may not be a value in the node itself, such as its type: Node-RED
// takes that for a config node that needs itself
const server = { id: 'ha-server', type: 'server', name: 'HA', version: 6 };
const action = (rest: object = {}) => ({
    id: 'old',
    type: 'api-call-service',
    z: 'tab',
    server: server.id,
    version: 8,
    x: 1,
    y: 1,
    wires: [[]],
    ...rest,
});

type NodeRed = Awaited<ReturnType<typeof startNodeRed>>;
type DeploymentType = 'full' | 'flows' | 'nodes';

let nodeRed: NodeRed;
let comms: WebSocket;
/** The ids of the nodes the server last said have issues */
let issueIds: string[];

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
    nodeRed = await startNodeRed({
        flows: [tab(false), server, action()],
        // There is no Home Assistant: the server points at a closed port
        credentials: {
            [server.id]: { host: 'http://127.0.0.1:9', access_token: 'token' },
        },
    });
    issueIds = [];
    comms = new WebSocket(`${nodeRed.url.replace('http', 'ws')}/comms`);
    comms.onmessage = ({ data }) => {
        for (const { topic, data: issues } of [JSON.parse(data)].flat()) {
            if (topic === 'homeassistant/issues') {
                issueIds = issues.map(({ nodeId }: any) => nodeId);
            }
        }
    };
    await new Promise((resolve) => (comms.onopen = resolve));
    comms.send(JSON.stringify({ subscribe: 'homeassistant/issues' }));
});

test.afterAll(async () => {
    comms?.close();
    await nodeRed?.stop();
});

async function deploy(type: DeploymentType, flows: object[]) {
    const response = await fetch(`${nodeRed.url}/flows`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Node-RED-API-Version': 'v2',
            'Node-RED-Deployment-Type': type,
        },
        body: JSON.stringify({ flows }),
    });
    expect(response.ok).toBe(true);
}

for (const type of ['full', 'flows', 'nodes'] as const) {
    test(`a "${type}" deploy follows a flow being locked and unlocked`, async () => {
        await deploy(type, [tab(true), server, action()]);
        await expect.poll(() => issueIds).toEqual(['old']);

        await deploy(type, [tab(false), server, action()]);
        await expect.poll(() => issueIds).toEqual([]);
    });
}

test('disabling a node drops its issue', async () => {
    await deploy('full', [tab(true), server, action()]);
    await expect.poll(() => issueIds).toEqual(['old']);

    await deploy('nodes', [tab(true), server, action({ d: true })]);
    await expect.poll(() => issueIds).toEqual([]);
});
