import { EventEmitter } from 'events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import InputError from '../../../../src/common/errors/InputError';
import ComparatorService from '../../../../src/common/services/ComparatorService';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import TransformState, {
    TransformType,
} from '../../../../src/common/TransformState';
import {
    ComparatorType,
    TimeUnit,
    TypedInputTypes,
} from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import HttpAPI from '../../../../src/homeAssistant/Http';
import WebsocketAPI from '../../../../src/homeAssistant/Websocket';
import {
    CurrentStateNode,
    CurrentStateNodeProperties,
    inputs,
    inputSchema,
} from '../../../../src/nodes/current-state';
import CurrentStateController from '../../../../src/nodes/current-state/CurrentStateController';
import { NodeMessage } from '../../../../src/types/nodes';
import { setupControllerTestHarnessGlobals } from '../../../helpers/controllerTestHarness';
import { entity, sendInput } from '../../../helpers/controllerTestUtils';

setupControllerTestHarnessGlobals();

const ENTITY_ID = 'binary_sensor.front_door';
const NOW = new Date('2024-01-10T12:00:00.000Z');
// The front door has been open for ten minutes
const CHANGED = new Date(NOW.getTime() - 10 * 60 * 1000).toISOString();

const ENTITY_TO_PAYLOAD = [
    {
        property: 'payload',
        propertyType: 'msg',
        value: '',
        valueType: 'entityState',
    },
    {
        property: 'data',
        propertyType: 'msg',
        value: '',
        valueType: 'entity',
    },
] as CurrentStateNodeProperties['outputProperties'];

function setup(config: Partial<CurrentStateNodeProperties> = {}) {
    const node = Object.assign(new EventEmitter(), {
        id: 'current_state',
        config: {
            entity_id: ENTITY_ID,
            state_type: TransformType.String,
            halt_if: '',
            halt_if_type: TypedInputTypes.String,
            halt_if_compare: ComparatorType.Is,
            for: '',
            forType: TypedInputTypes.Number,
            forUnits: TimeUnit.Minutes,
            blockInputOverrides: false,
            outputProperties: ENTITY_TO_PAYLOAD,
            ...config,
        },
        context: () => ({
            flow: { get: vi.fn() },
            global: { get: vi.fn() },
            get: vi.fn(),
        }),
        debug: vi.fn(),
    }) as unknown as CurrentStateNode;

    const states: Record<string, ReturnType<typeof entity>> = {
        [ENTITY_ID]: entity(ENTITY_ID, 'on', {}, CHANGED),
        'sensor.temperature': entity('sensor.temperature', '21.5'),
        'binary_sensor.back_door': entity(
            'binary_sensor.back_door',
            'off',
            {},
            CHANGED,
        ),
    };
    const websocket = mock<WebsocketAPI>({ isConnected: true });
    websocket.getState.mockImplementation(
        (entityId) => (states[entityId!] ?? null) as never,
    );
    websocket.getStates.mockReturnValue(states as never);
    const homeAssistant = new HomeAssistant({
        websocketAPI: websocket,
        httpAPI: mock<HttpAPI>(),
        eventBus: new EventEmitter(),
    });
    const status = mock<Status>();
    const controllerDeps = createControllerDependencies(node, homeAssistant);
    const transformState = new TransformState();

    // eslint-disable-next-line no-new
    new CurrentStateController({
        comparatorService: new ComparatorService({
            nodeRedContextService: controllerDeps.nodeRedContextService,
            homeAssistant,
            jsonataService: controllerDeps.jsonataService,
            transformState,
        }),
        inputService: new InputService<CurrentStateNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        node,
        status,
        transformState,
        ...controllerDeps,
    });

    return {
        status,
        input: (message: NodeMessage = {}) => sendInput(node as any, message),
    };
}

function outputOf(send: ReturnType<typeof vi.fn>) {
    expect(send).toHaveBeenCalledTimes(1);
    const [first, second] = send.mock.calls[0][0];
    return first ? 1 : second ? 2 : 0;
}

describe('CurrentStateController', () => {
    let harness: ReturnType<typeof setup>;

    beforeEach(() => {
        vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
        harness = setup();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('entity', () => {
        it('sends the state on the first output without a condition', async () => {
            const { send, done } = await harness.input({ topic: 'door' });

            expect(send).toHaveBeenCalledWith([
                {
                    topic: 'door',
                    payload: 'on',
                    data: entity(ENTITY_ID, 'on', {}, CHANGED),
                },
                null,
            ]);
            expect(done).toHaveBeenCalledWith();
            expect(harness.status.setSuccess).toHaveBeenCalledWith('on');
        });

        it.each([
            ['payload.entity_id', { entity_id: 'binary_sensor.back_door' }],
            ['payload.entityId', { entityId: 'binary_sensor.back_door' }],
        ])('uses the entity from %s', async (_, payload) => {
            const { send } = await harness.input({ payload });

            expect(send.mock.calls[0][0][0].payload).toBe('off');
        });

        it('renders a template in the entity id', async () => {
            harness = setup({ entity_id: 'binary_sensor.{{topic}}' });

            const { send } = await harness.input({ topic: 'back_door' });

            expect(send.mock.calls[0][0][0].payload).toBe('off');
        });

        it('fails when the entity does not exist', async () => {
            const { send, done } = await harness.input({
                payload: { entity_id: 'binary_sensor.garage_door' },
            });

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(expect.any(InputError));
            expect(done.mock.calls[0][0].message).toBe(
                'Entity could not be found in cache for entityId: binary_sensor.garage_door',
            );
            expect(harness.status.setFailed).toHaveBeenCalledWith('not found');
        });
    });

    describe('if state', () => {
        it('sends on the first output when the state matches', async () => {
            harness = setup({ halt_if: 'on' });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(1);
            expect(harness.status.setSuccess).toHaveBeenCalledWith('on');
        });

        it('sends on the second output when the state does not match', async () => {
            harness = setup({ halt_if: 'off' });

            const { send, done } = await harness.input();

            expect(outputOf(send)).toBe(2);
            expect(send.mock.calls[0][0][1].payload).toBe('on');
            expect(done).toHaveBeenCalledWith();
            expect(harness.status.setFailed).toHaveBeenCalledWith('on');
        });

        it.each([
            ['on', 1],
            ['off', 2],
        ])(
            'compares %s with the Home Assistant booleans',
            async (state, output) => {
                harness = setup({
                    entity_id:
                        state === 'on' ? ENTITY_ID : 'binary_sensor.back_door',
                    halt_if_type: 'habool',
                    halt_if_compare: ComparatorType.Includes,
                });

                const { send } = await harness.input();

                expect(outputOf(send)).toBe(output);
            },
        );

        it('compares against a value in the message', async () => {
            harness = setup({
                halt_if: 'expected',
                halt_if_type: TypedInputTypes.Message,
            });

            const { send } = await harness.input({ expected: 'off' });

            expect(outputOf(send)).toBe(2);
        });

        it('compares numbers with the state as a number', async () => {
            harness = setup({
                halt_if: '5',
                halt_if_type: TypedInputTypes.Number,
                halt_if_compare: ComparatorType.IsGreaterThan,
                state_type: TransformType.Number,
                entity_id: 'sensor.temperature',
            });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(1);
        });
    });

    describe('for', () => {
        it.each([
            ['5', TimeUnit.Minutes, 1],
            ['15', TimeUnit.Minutes, 2],
            ['599', TimeUnit.Seconds, 1],
            ['601', TimeUnit.Seconds, 2],
            ['1', TimeUnit.Hours, 2],
        ])(
            'checks the state has been the same for %s %s',
            async (duration, units, output) => {
                harness = setup({
                    halt_if: 'on',
                    for: duration,
                    forUnits: units,
                });

                const { send } = await harness.input();

                expect(outputOf(send)).toBe(output);
            },
        );

        it('checks the duration for is not', async () => {
            harness = setup({
                halt_if: 'off',
                halt_if_compare: ComparatorType.IsNot,
                for: '15',
            });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(2);
        });

        it('checks the duration for Home Assistant booleans', async () => {
            harness = setup({
                halt_if_type: 'habool',
                halt_if_compare: ComparatorType.Includes,
                for: '15',
            });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(2);
        });

        it('takes the duration from the message', async () => {
            harness = setup({
                halt_if: 'on',
                for: 'minutes',
                forType: TypedInputTypes.Message,
            });

            const short = await harness.input({ minutes: 5 });
            const long = await harness.input({ minutes: 15 });

            expect(outputOf(short.send)).toBe(1);
            expect(outputOf(long.send)).toBe(2);
        });

        it('does not check the duration when the state does not match', async () => {
            harness = setup({ halt_if: 'off', for: 'nope' });

            const { send, done } = await harness.input();

            expect(outputOf(send)).toBe(2);
            expect(done).toHaveBeenCalledWith();
        });

        it('does not check the duration for other comparisons', async () => {
            harness = setup({
                halt_if: 'o',
                halt_if_compare: ComparatorType.StartsWith,
                for: '15',
            });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(1);
        });

        it('does not check the duration without a condition', async () => {
            harness = setup({ for: '15' });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(1);
        });

        it('does not check a duration of zero', async () => {
            harness = setup({ halt_if: 'on', for: '0' });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(1);
        });

        it.each([
            ['a negative', -5],
            ['a non-numeric', 'soon'],
        ])('fails for %s duration', async (_, minutes) => {
            harness = setup({
                halt_if: 'on',
                for: 'minutes',
                forType: TypedInputTypes.Message,
            });

            const { send, done } = await harness.input({ minutes });

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledWith(expect.any(InputError));
            expect(done.mock.calls[0][0].message).toBe(
                `Invalid for value: ${minutes}`,
            );
        });
    });
});
