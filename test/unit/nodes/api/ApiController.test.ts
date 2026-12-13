import { EventEmitter } from 'events';
import { NodeAPI } from 'node-red';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import InputService from '../../../../src/common/services/InputService';
import { setRED } from '../../../../src/globals';
import ApiController from '../../../../src/nodes/api/ApiController';
import { ApiProtocol } from '../../../../src/nodes/api/const';

async function send(payload: Record<string, unknown>) {
    const node = Object.assign(new EventEmitter(), {
        config: {},
        context: vi.fn(),
        debug: vi.fn(),
        error: vi.fn(),
    });
    const homeAssistant = mock<any>({ websocket: { isConnected: true } });
    // eslint-disable-next-line no-new
    new ApiController({
        ...mock<any>(),
        node,
        homeAssistant,
        inputService: new InputService({
            inputs: {
                protocol: { messageProp: 'payload.protocol' },
                data: { messageProp: 'payload.data' },
            },
            nodeConfig: {} as any,
        }),
    });
    const done = vi.fn();
    await node.listeners('input')[0]({ payload }, vi.fn(), done);

    return done;
}

describe('ApiController', () => {
    beforeAll(() => {
        const RED = mock<NodeAPI>();
        RED._.mockImplementation((key: string) => key);
        setRED(RED);
    });

    it.each([
        ['no data', undefined],
        ['text for data', 'ping'],
        ['data without a type', {}],
    ])('asks for a type on a websocket call with %s', async (_, data) => {
        const done = await send({ protocol: ApiProtocol.Websocket, data });

        expect(done).toHaveBeenCalledWith(
            expect.objectContaining({
                message: 'ha-api.error.requires_type',
            }),
        );
    });
});
