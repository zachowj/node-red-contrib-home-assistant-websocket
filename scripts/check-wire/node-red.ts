// Node-RED with the package under test, in a process of its own. main.ts starts
// it with a `NodeRedOptions` argument and sends it `Request`s.
import http from 'node:http';

import RED from 'node-red';

export type NodeRedOptions = { userDir: string; nodesDir: string };

export type Request =
    | { type: 'inject'; id: string; msg: Record<string, unknown> }
    /** The messages that reached a sink so far. */
    | { type: 'received'; id: string };

async function run({ userDir, nodesDir }: NodeRedOptions) {
    const settings = {
        userDir,
        nodesDir,
        flowFile: 'flows.json',
        credentialSecret: false,
        disableEditor: true,
        httpAdminRoot: false,
        httpNodeRoot: false,
        telemetry: { enabled: false },
        logging: { console: { level: 'warn' } },
    };
    RED.init(http.createServer(), settings as any);
    const received = new Map<string, unknown[]>();
    RED.hooks.add('onReceive.check', ({ destination, msg }: any) => {
        const id: string = destination.id;
        received.set(id, [...(received.get(id) ?? []), msg.payload]);
    });
    await RED.start();

    process.on('message', (request: Request) => {
        if (request.type === 'inject') {
            // null until the flows have started
            (RED.nodes as any).getNode(request.id)?.receive(request.msg);
        }
        process.send!({
            value:
                request.type === 'received'
                    ? (received.get(request.id) ?? [])
                    : null,
        });
    });
}

await run(JSON.parse(process.argv[2]));
