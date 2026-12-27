import { EventEmitter } from 'events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import type {
    Condition,
    ConditionGroup,
    Operator,
} from '../../../../src/common/conditions/types';
import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import InputError from '../../../../src/common/errors/InputError';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { TimeUnit, TypedInputTypes } from '../../../../src/const';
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

function tree(...conditions: Condition[]): ConditionGroup {
    return { condition: 'and', conditions };
}

function stateIs(
    value: string,
    operator: Operator = 'is',
    valueType: 'str' | 'num' | 'msg' = 'str',
): Condition {
    return {
        condition: 'trigger_entity',
        state: 'new',
        property: 'state',
        operator,
        values: [{ value, valueType }],
    };
}

function setup(config: Partial<CurrentStateNodeProperties> = {}) {
    const node = Object.assign(new EventEmitter(), {
        id: 'current_state',
        config: {
            entity_id: ENTITY_ID,
            conditions: tree(),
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

    // eslint-disable-next-line no-new
    new CurrentStateController({
        haBooleans: ['on'],
        inputService: new InputService<CurrentStateNodeProperties>({
            inputs,
            nodeConfig: node.config,
            schema: inputSchema,
        }),
        node,
        status,
        ...controllerDeps,
    });

    // The harness has no JSONata engine
    const jsonata = vi
        .spyOn(controllerDeps.jsonataService, 'evaluate')
        .mockResolvedValue(true);

    return {
        status,
        jsonata,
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

        it('prefers payload.entityId when both are set', async () => {
            const { send } = await harness.input({
                payload: {
                    entity_id: 'sensor.temperature',
                    entityId: 'binary_sensor.back_door',
                },
            });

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

    describe('conditions', () => {
        it('sends on the first output when they pass', async () => {
            harness = setup({ conditions: tree(stateIs('on')) });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(1);
            expect(harness.status.setSuccess).toHaveBeenCalledWith('on');
        });

        it('sends on the second output when they fail', async () => {
            harness = setup({ conditions: tree(stateIs('off')) });

            const { send, done } = await harness.input();

            expect(outputOf(send)).toBe(2);
            expect(send.mock.calls[0][0][1].payload).toBe('on');
            expect(done).toHaveBeenCalledWith();
            expect(harness.status.setFailed).toHaveBeenCalledWith('on');
        });

        it('takes a value from the input message', async () => {
            harness = setup({
                conditions: tree(stateIs('expected', 'is', 'msg')),
            });

            const { send } = await harness.input({ expected: 'off' });

            expect(outputOf(send)).toBe(2);
        });

        it('tests a property of the input message', async () => {
            harness = setup({
                conditions: tree({
                    condition: 'context',
                    property: 'payload',
                    propertyType: 'msg',
                    operator: 'is',
                    values: [{ value: 'go', valueType: 'str' }],
                }),
            });

            const { send } = await harness.input({ payload: 'go' });

            expect(outputOf(send)).toBe(1);
        });

        it('gives JSONata the input message and the entity', async () => {
            harness = setup({
                conditions: tree({ condition: 'jsonata', expression: 'x' }),
            });
            // Copied: the outputs are written to the same message afterwards
            let seen: unknown;
            harness.jsonata.mockImplementation(async (_, objs) => {
                seen = structuredClone(objs);
                return true;
            });

            const { send } = await harness.input({ payload: 'go' });

            expect(outputOf(send)).toBe(1);
            expect(seen).toMatchObject({
                entity: { entity_id: ENTITY_ID, state: 'on' },
                message: { payload: 'go' },
            });
        });

        it('tests another entity', async () => {
            harness = setup({
                conditions: tree({
                    condition: 'entity',
                    entity: 'binary_sensor.back_door',
                    property: 'state',
                    operator: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                }),
            });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(2);
        });

        it('tests the entity from the input message', async () => {
            harness = setup({ conditions: tree(stateIs('off')) });

            const { send } = await harness.input({
                payload: { entity_id: 'binary_sensor.back_door' },
            });

            expect(outputOf(send)).toBe(1);
        });
    });

    describe('for', () => {
        const isOn = tree(stateIs('on'));

        it.each([
            ['5', TimeUnit.Minutes, 1],
            ['15', TimeUnit.Minutes, 2],
            ['599', TimeUnit.Seconds, 1],
            ['601', TimeUnit.Seconds, 2],
            ['1', TimeUnit.Hours, 2],
        ])(
            'checks the state last changed more than %s %s ago',
            async (duration, units, output) => {
                harness = setup({
                    conditions: isOn,
                    for: duration,
                    forUnits: units,
                });

                const { send } = await harness.input();

                expect(outputOf(send)).toBe(output);
            },
        );

        it('applies to the whole tree once any state test counts', async () => {
            harness = setup({
                conditions: {
                    condition: 'or',
                    conditions: [
                        stateIs('off'),
                        {
                            condition: 'jsonata',
                            expression: 'true',
                        },
                    ],
                },
                for: '15',
            });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(2);
        });

        it('is ignored when only the order of the state is tested', async () => {
            harness = setup({
                entity_id: 'sensor.temperature',
                conditions: tree(stateIs('20', 'gt', 'num')),
                for: 'nope',
            });

            const { send, done } = await harness.input();

            expect(outputOf(send)).toBe(1);
            expect(done).toHaveBeenCalledWith();
        });

        it('is ignored without conditions', async () => {
            harness = setup({ for: '15' });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(1);
        });

        it('takes the duration from the message', async () => {
            harness = setup({
                conditions: isOn,
                for: 'minutes',
                forType: TypedInputTypes.Message,
            });

            const short = await harness.input({ minutes: 5 });
            const long = await harness.input({ minutes: 15 });

            expect(outputOf(short.send)).toBe(1);
            expect(outputOf(long.send)).toBe(2);
        });

        it('does not read the duration when the conditions fail', async () => {
            harness = setup({
                conditions: tree(stateIs('off')),
                for: 'nope',
            });

            const { send, done } = await harness.input();

            expect(outputOf(send)).toBe(2);
            expect(done).toHaveBeenCalledWith();
        });

        it('does not check a duration of zero', async () => {
            harness = setup({ conditions: isOn, for: '0' });

            const { send } = await harness.input();

            expect(outputOf(send)).toBe(1);
        });

        it.each([
            ['a negative', -5],
            ['a non-numeric', 'soon'],
        ])('fails for %s duration', async (_, minutes) => {
            harness = setup({
                conditions: isOn,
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
