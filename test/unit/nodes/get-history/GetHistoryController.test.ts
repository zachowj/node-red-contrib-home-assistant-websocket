import { EventEmitter } from 'events';
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import InputError from '../../../../src/common/errors/InputError';
import NoConnectionError from '../../../../src/common/errors/NoConnectionError';
import InputService from '../../../../src/common/services/InputService';
import { ContextLocation } from '../../../../src/common/services/NodeRedContextService';
import Status from '../../../../src/common/status/Status';
import { RED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import {
    GetHistoryNode,
    GetHistoryNodeProperties,
    inputs,
    inputSchema,
} from '../../../../src/nodes/get-history';
import {
    EntityFilterType,
    OutputType,
} from '../../../../src/nodes/get-history/const';
import GetHistoryController from '../../../../src/nodes/get-history/GetHistoryController';
import { NodeMessage } from '../../../../src/types/nodes';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';
import { sendInput } from '../../../helpers/controllerTestUtils';

setupControllerTestHarnessGlobals();

const ENTITY_ID = 'binary_sensor.central_heating_state';
const NOW = new Date('2024-01-10T12:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function history(entityId: string, ...states: string[]) {
    return states.map((state) => ({ entity_id: entityId, state }));
}

// After migration the dates are startDate and endDate
type Config = Partial<GetHistoryNodeProperties> & {
    startDate?: string;
    endDate?: string;
};

function setup(config: Config = {}) {
    const flow = new Map<string, unknown>();
    const node = Object.assign(new EventEmitter(), {
        id: 'get_history',
        config: {
            startDate: '',
            endDate: '',
            entityId: ENTITY_ID,
            entityIdType: EntityFilterType.Equals,
            useRelativeTime: false,
            relativeTime: '',
            flatten: true,
            outputType: OutputType.Array,
            outputLocationType: ContextLocation.Msg,
            outputLocation: 'payload',
            ...config,
        },
        context: () => ({
            flow: {
                get: (key: string) => flow.get(key),
                set: (key: string, value: unknown) => flow.set(key, value),
            },
            global: { get: vi.fn() },
            get: vi.fn(),
        }),
        debug: vi.fn(),
    }) as unknown as GetHistoryNode;

    const websocket = mock<WebsocketAPI>({ isConnected: true });
    websocket.getStates.mockReturnValue({
        [ENTITY_ID]: {},
        'sensor.outside_temperature': {},
        'sensor.inside_temperature': {},
    } as never);
    const http = mock<HttpAPI>();
    http.getHistory.mockResolvedValue(history(ENTITY_ID, 'on', 'off') as never);
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: http,
        eventBus: new EventEmitter(),
    });
    const status = mock<Status>();

    // eslint-disable-next-line no-new
    new GetHistoryController({
        inputService: new InputService<GetHistoryNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        node,
        status,
        ...createControllerDependencies(node, homeAssistant),
    });

    return {
        flow,
        http,
        status,
        websocket,
        input: (message: NodeMessage = {}) => sendInput(node as any, message),
    };
}

describe('GetHistoryController', () => {
    let harness: ReturnType<typeof setup>;

    beforeAll(() => {
        Object.assign(RED.util, {
            generateId: () => 'parts_id',
            cloneMessage: (message: NodeMessage) => structuredClone(message),
        });
    });

    beforeEach(() => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        harness = setup();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('dates', () => {
        it('requests the dates from the config', async () => {
            harness = setup({
                startDate: '2024-01-04T00:00:00.000Z',
                endDate: '2024-01-05T00:00:00.000Z',
            });

            await harness.input();

            expect(harness.http.getHistory).toHaveBeenCalledWith(
                '2024-01-04T00:00:00.000Z',
                ENTITY_ID,
                '2024-01-05T00:00:00.000Z',
                true,
            );
        });

        it('leaves out dates that are not set', async () => {
            await harness.input();

            expect(harness.http.getHistory).toHaveBeenCalledWith(
                '',
                ENTITY_ID,
                '',
                true,
            );
        });

        it('requests the relative time from the config up to now', async () => {
            harness = setup({
                startDate: '2024-01-04T00:00:00.000Z',
                useRelativeTime: true,
                relativeTime: '1 day',
            });

            await harness.input();

            expect(harness.http.getHistory).toHaveBeenCalledWith(
                new Date(NOW.getTime() - DAY_MS).toISOString(),
                ENTITY_ID,
                NOW.toISOString(),
                true,
            );
        });

        it('uses message dates when relative time is enabled in the config', async () => {
            harness = setup({ useRelativeTime: true, relativeTime: '1 day' });

            await harness.input({
                payload: {
                    startDate: '2024-01-04T00:00:00.000Z',
                    endDate: '2024-01-05T00:00:00.000Z',
                },
            });

            expect(harness.http.getHistory).toHaveBeenCalledWith(
                '2024-01-04T00:00:00.000Z',
                ENTITY_ID,
                '2024-01-05T00:00:00.000Z',
                true,
            );
        });

        it('uses a relative time from the message over the config dates', async () => {
            harness = setup({
                startDate: '2024-01-04T00:00:00.000Z',
                endDate: '2024-01-05T00:00:00.000Z',
            });

            await harness.input({ payload: { relativeTime: '2h' } });

            expect(harness.http.getHistory).toHaveBeenCalledWith(
                new Date(NOW.getTime() - 2 * 60 * 60 * 1000).toISOString(),
                ENTITY_ID,
                NOW.toISOString(),
                true,
            );
        });

        it('rejects a relative time it cannot read', async () => {
            const { send, done } = await harness.input({
                payload: { relativeTime: 'soon' },
            });

            expect(harness.http.getHistory).not.toHaveBeenCalled();
            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(expect.any(InputError));
            expect(done.mock.calls[0][0].message).toBe(
                'api-get-history.error.invalid_relative_time',
            );
        });
    });

    describe('entities', () => {
        it('renders a template in the entity id from the config', async () => {
            harness = setup({ entityId: 'sensor.{{payload}}_temperature' });

            await harness.input({ payload: 'outside' });

            expect(harness.http.getHistory.mock.calls[0][1]).toBe(
                'sensor.outside_temperature',
            );
        });

        it('does not render a template in the entity id from the message', async () => {
            await harness.input({ payload: { entityId: 'sensor.{{topic}}' } });

            expect(harness.http.getHistory.mock.calls[0][1]).toBe(
                'sensor.{{topic}}',
            );
        });

        it('requests every entity a regex matches', async () => {
            harness = setup({
                entityId: '^sensor\\..*_temperature$',
                entityIdType: EntityFilterType.Regex,
            });

            await harness.input();

            expect(harness.http.getHistory.mock.calls[0][1]).toBe(
                'sensor.outside_temperature,sensor.inside_temperature',
            );
        });

        it('fails when the regex matches no entities', async () => {
            harness = setup({
                entityId: '^light\\.',
                entityIdType: EntityFilterType.Regex,
            });

            const { send, done } = await harness.input();

            expect(harness.http.getHistory).not.toHaveBeenCalled();
            expect(send).not.toHaveBeenCalled();
            expect(done.mock.calls[0][0].message).toBe(
                'api-get-history.error.no_entity_ids_matched',
            );
        });
    });

    describe('output', () => {
        it('sets the results as an array in the message', async () => {
            const { send, done } = await harness.input({ topic: 'heating' });

            expect(send).toHaveBeenCalledWith({
                topic: 'heating',
                payload: history(ENTITY_ID, 'on', 'off'),
            });
            expect(done).toHaveBeenCalledWith();
            expect(harness.status.setSending).toHaveBeenCalledWith(
                'api-get-history.status.requesting',
            );
            expect(harness.status.setSuccess).toHaveBeenCalled();
        });

        it('sets the results as an array in flow context', async () => {
            harness = setup({
                outputLocationType: ContextLocation.Flow,
                outputLocation: 'heating',
            });

            const { send } = await harness.input({ payload: 'in' });

            expect(harness.flow.get('heating')).toEqual(
                history(ENTITY_ID, 'on', 'off'),
            );
            expect(send).toHaveBeenCalledWith({ payload: 'in' });
        });

        it('sends an empty array when there is no history', async () => {
            harness.http.getHistory.mockResolvedValue([]);

            const { send } = await harness.input();

            expect(send).toHaveBeenCalledWith({ payload: [] });
        });

        it('sends one message for each history entry when split', async () => {
            harness = setup({ outputType: OutputType.Split });

            const { send, done } = await harness.input({ _msgid: 'abc' });

            expect(send.mock.calls.map(([message]) => message)).toEqual([
                {
                    payload: { entity_id: ENTITY_ID, state: 'on' },
                    parts: { id: 'parts_id', count: 2, index: 0 },
                },
                {
                    payload: { entity_id: ENTITY_ID, state: 'off' },
                    parts: { id: 'parts_id', count: 2, index: 1 },
                },
            ]);
            expect(done).toHaveBeenCalledWith();
        });

        it('splits the entries of a single entity that is not flattened', async () => {
            harness = setup({ outputType: OutputType.Split, flatten: false });
            harness.http.getHistory.mockResolvedValue([
                history(ENTITY_ID, 'on', 'off'),
            ] as never);

            const { send } = await harness.input();

            expect(harness.http.getHistory.mock.calls[0][3]).toBe(false);
            expect(send.mock.calls.map(([message]) => message.payload)).toEqual(
                history(ENTITY_ID, 'on', 'off'),
            );
        });

        it('splits by entity for a regex that is not flattened', async () => {
            const outside = history('sensor.outside_temperature', '10', '11');
            const inside = history('sensor.inside_temperature', '20');
            harness = setup({
                entityId: '_temperature$',
                entityIdType: EntityFilterType.Regex,
                outputType: OutputType.Split,
                flatten: false,
            });
            harness.http.getHistory.mockResolvedValue([
                outside,
                inside,
            ] as never);

            const { send } = await harness.input();

            expect(send.mock.calls.map(([message]) => message.payload)).toEqual(
                [outside, inside],
            );
        });

        it('sends nothing and shows no results when split and there is no history', async () => {
            harness = setup({ outputType: OutputType.Split });
            harness.http.getHistory.mockResolvedValue([]);

            const { send, done } = await harness.input();

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith();
            expect(harness.status.setFailed).toHaveBeenCalledWith(
                'api-get-history.status.no_results',
            );
            expect(harness.status.setSuccess).not.toHaveBeenCalled();
        });
    });

    it('reports a request error and sends nothing', async () => {
        harness.http.getHistory.mockRejectedValue(new Error('timeout'));

        const { send, done } = await harness.input();

        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(new Error('timeout'));
        expect(harness.status.setFailed).toHaveBeenCalled();
    });

    it('fails without calling Home Assistant when not connected', async () => {
        Object.assign(harness.websocket, { isConnected: false });

        const { send, done } = await harness.input();

        expect(harness.http.getHistory).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledWith(expect.any(NoConnectionError));
    });
});
