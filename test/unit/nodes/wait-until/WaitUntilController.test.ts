import { EventEmitter } from 'events';
import { NodeAPI, NodeContext } from 'node-red';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, mockDeep } from 'vitest-mock-extended';

import { IdSelectorType } from '../../../../src/common/const';
import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import { InputProperties } from '../../../../src/common/controllers/InputOutputController';
import InputError from '../../../../src/common/errors/InputError';
import { inputErrorHandler } from '../../../../src/common/errors/inputErrorHandler';
import ClientEvents from '../../../../src/common/events/ClientEvents';
import ComparatorService from '../../../../src/common/services/ComparatorService';
import {
    DataSource,
    ParsedMessage,
} from '../../../../src/common/services/InputService';
import JSONataService from '../../../../src/common/services/JSONataService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import Status from '../../../../src/common/status/Status';
import {
    ComparatorType,
    TimeUnit,
    TypedInputTypes,
} from '../../../../src/const';
import { RED, setRED } from '../../../../src/globals';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import {
    WaitUntilNode,
    WaitUntilNodeProperties,
} from '../../../../src/nodes/wait-until';
import WaitUntilController from '../../../../src/nodes/wait-until/WaitUntilController';

class TestNode extends EventEmitter {
    config: WaitUntilNodeProperties;
    debug = vi.fn();
    warn = vi.fn();

    constructor(config: WaitUntilNodeProperties) {
        super();
        this.config = config;
    }

    context() {
        return mockDeep<NodeContext>();
    }
}

function createTestContext(
    comparatorService = mock<ComparatorService>(),
    {
        jsonataService,
        outputProperties = [],
        typedInputService,
    }: {
        jsonataService?: JSONataService;
        outputProperties?: WaitUntilNodeProperties['outputProperties'];
        typedInputService?: TypedInputService;
    } = {},
) {
    const node = new TestNode({
        id: 'wait-until',
        type: 'ha-wait-until',
        name: 'Wait until',
        z: 'flow',
        version: 3,
        entities: {
            [IdSelectorType.Entity]: ['{{ payload.entity_id }}'],
            [IdSelectorType.Substring]: [],
            [IdSelectorType.Regex]: [],
        },
        property: 'state',
        comparator: ComparatorType.Is,
        value: 'off',
        valueType: TypedInputTypes.String,
        timeout: '0',
        timeoutType: TypedInputTypes.Number,
        timeoutUnits: TimeUnit.Seconds,
        checkCurrentState: false,
        blockInputOverrides: false,
        outputProperties,
    });
    const homeAssistant = mockDeep<HomeAssistant>({
        websocket: {
            getStates: () => ({}),
        },
    });
    const clientEvents = mock<ClientEvents>();
    clientEvents.addListener.mockReturnValue(vi.fn());
    const status = mock<Status>();
    const controller = new WaitUntilController({
        node: node as unknown as WaitUntilNode,
        status,
        inputService: mock(),
        comparatorService,
        clientEvents,
        ...createControllerDependencies(
            node as unknown as WaitUntilNode,
            homeAssistant,
        ),
        ...(typedInputService ? { typedInputService } : {}),
        ...(jsonataService ? { jsonataService } : {}),
    });
    const onInput = (
        controller as unknown as {
            onInput: (properties: InputProperties) => Promise<void>;
        }
    ).onInput.bind(controller);
    const parsedMessage = (timeout = '0'): ParsedMessage => ({
        entities: {
            key: 'entities',
            value: node.config.entities,
            source: DataSource.Config,
        },
        property: {
            key: 'property',
            value: 'state',
            source: DataSource.Config,
        },
        comparator: {
            key: 'comparator',
            value: ComparatorType.Is,
            source: DataSource.Config,
        },
        value: {
            key: 'value',
            value: 'off',
            source: DataSource.Config,
        },
        valueType: {
            key: 'valueType',
            value: TypedInputTypes.String,
            source: DataSource.Config,
        },
        timeout: {
            key: 'timeout',
            value: timeout,
            source: DataSource.Config,
        },
        timeoutUnits: {
            key: 'timeoutUnits',
            value: TimeUnit.Seconds,
            source: DataSource.Config,
        },
        checkCurrentState: {
            key: 'checkCurrentState',
            value: false,
            source: DataSource.Config,
        },
    });

    return {
        clientEvents,
        homeAssistant,
        node,
        onInput,
        parsedMessage,
        status,
    };
}

type TestContext = ReturnType<typeof createTestContext>;

function parsedMessageWithCurrentState(
    context: TestContext,
    timeout = '1',
): ParsedMessage {
    const parsedMessage = context.parsedMessage(timeout);
    parsedMessage.checkCurrentState.value = true;
    return parsedMessage;
}

// Runs an input through the controller and completes it with `done` on a
// thrown error, the way InputOutputController does.
async function submitInput(
    context: TestContext,
    overrides: Partial<InputProperties> = {},
): Promise<void> {
    const properties: InputProperties = {
        message: { payload: { entity_id: 'light.kitchen' } },
        parsedMessage: context.parsedMessage('1'),
        send: vi.fn(),
        done: vi.fn(),
        ...overrides,
    };

    try {
        await context.onInput(properties);
    } catch (e) {
        inputErrorHandler(e, {
            done: properties.done,
            status: context.status,
        });
    }
}

function getStateChangeHandler(
    clientEvents: ReturnType<typeof mock<ClientEvents>>,
) {
    const eventHandler = clientEvents.addListener.mock.calls.at(-1)?.[1];
    if (!eventHandler) {
        throw new Error('Expected a state change listener');
    }

    return eventHandler;
}

const matchingEvent = {
    event: {
        entity_id: 'light.kitchen',
        new_state: {
            entity_id: 'light.kitchen',
            state: 'off',
            attributes: {},
        },
    },
};

/**
 * Starts a wait with a 1 second timeout. Its output property is built by a
 * typed input whose first value stays pending until `finishOutput` is called,
 * so whichever outcome (timeout or match) builds its output first is held
 * in the middle of building it.
 */
async function startWaitWithPendingOutput() {
    let finishOutput: (value: unknown) => void = () => {};
    const typedInputService = mock<TypedInputService>();
    typedInputService.getValue
        .mockImplementationOnce(
            () => new Promise((resolve) => (finishOutput = resolve)),
        )
        .mockResolvedValue('on');
    const comparatorService = mock<ComparatorService>();
    comparatorService.getComparatorResult.mockResolvedValue(true);
    const context = createTestContext(comparatorService, {
        outputProperties: [
            {
                property: 'result',
                propertyType: 'msg',
                value: '',
                valueType: 'entityState',
            },
        ],
        typedInputService,
    });
    const send = vi.fn();
    const done = vi.fn();
    const message = { payload: { entity_id: 'light.kitchen' } };

    await context.onInput({
        message,
        parsedMessage: context.parsedMessage('1'),
        send,
        done,
    });

    const eventHandler = getStateChangeHandler(context.clientEvents);

    return {
        ...context,
        done,
        eventHandler,
        finishOutput: async () => {
            finishOutput('on');
            await vi.runAllTimersAsync();
        },
        message,
        reset: async () => {
            const resetDone = vi.fn();
            context.node.emit('input', { reset: true }, vi.fn(), resetDone);
            await vi.waitFor(() => expect(resetDone).toHaveBeenCalled());
        },
        send,
        typedInputService,
    };
}

async function startTimeoutBuildingOutput() {
    const context = await startWaitWithPendingOutput();
    await vi.advanceTimersByTimeAsync(1000);
    expect(context.typedInputService.getValue).toHaveBeenCalledTimes(1);

    return context;
}

async function startMatchBuildingOutput() {
    const context = await startWaitWithPendingOutput();
    const match = context.eventHandler(matchingEvent);
    await vi.waitFor(() =>
        expect(context.typedInputService.getValue).toHaveBeenCalledTimes(1),
    );

    return {
        ...context,
        finishOutput: async () => {
            await context.finishOutput();
            await match;
        },
    };
}

beforeEach(() => {
    const red = mockDeep<NodeAPI>();
    red._.mockImplementation((key: string) => key);
    setRED(red);
});

describe('WaitUntilController', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('renders configured entity templates independently for each input', async () => {
        const { clientEvents, node, onInput, parsedMessage } =
            createTestContext();

        for (const entityId of ['light.kitchen', 'light.kitchen_cooking']) {
            await onInput({
                message: { payload: { entity_id: entityId } },
                parsedMessage: parsedMessage(),
                send: vi.fn(),
                done: vi.fn(),
            });
        }

        expect(
            clientEvents.addListener.mock.calls.map(([event]) => event),
        ).toEqual([
            'ha_events:state_changed:light.kitchen',
            'ha_events:state_changed:light.kitchen_cooking',
        ]);
        expect(node.config.entities[IdSelectorType.Entity]).toEqual([
            '{{ payload.entity_id }}',
        ]);
    });

    it('sends only once when matching events overlap', async () => {
        const comparisonResolvers: ((result: boolean) => void)[] = [];
        const comparatorService = mock<ComparatorService>();
        comparatorService.getComparatorResult.mockImplementation(
            () => new Promise((resolve) => comparisonResolvers.push(resolve)),
        );
        const { clientEvents, onInput, parsedMessage } =
            createTestContext(comparatorService);
        const send = vi.fn();
        const done = vi.fn();

        await onInput({
            message: { payload: { entity_id: 'light.kitchen' } },
            parsedMessage: parsedMessage(),
            send,
            done,
        });

        const eventHandler = getStateChangeHandler(clientEvents);

        const event = {
            event: {
                entity_id: 'light.kitchen',
                new_state: {
                    entity_id: 'light.kitchen',
                    state: 'off',
                    attributes: {},
                },
            },
        };
        const firstEvent = eventHandler(event);
        const secondEvent = eventHandler(event);

        expect(comparisonResolvers).toHaveLength(2);
        comparisonResolvers.forEach((resolve) => resolve(true));
        await Promise.all([firstEvent, secondEvent]);

        expect(send).toHaveBeenCalledTimes(1);
        expect(done).toHaveBeenCalledTimes(1);
    });

    it('completes a waiting input without sending when a new input replaces it', async () => {
        const { onInput, parsedMessage } = createTestContext();
        const send = vi.fn();
        const done = vi.fn();

        await onInput({
            message: { payload: { entity_id: 'light.kitchen' } },
            parsedMessage: parsedMessage(),
            send,
            done,
        });
        await onInput({
            message: { payload: { entity_id: 'light.kitchen' } },
            parsedMessage: parsedMessage(),
            send: vi.fn(),
            done: vi.fn(),
        });

        expect(send).not.toHaveBeenCalled();
        expect(done).toHaveBeenCalledTimes(1);
        expect(done).toHaveBeenCalledWith();
    });

    it('compares a removed entity as having no state', async () => {
        const comparatorService = mock<ComparatorService>();
        comparatorService.getComparatorResult.mockResolvedValue(false);
        const { clientEvents, onInput, parsedMessage } =
            createTestContext(comparatorService);

        await onInput({
            message: { payload: { entity_id: 'light.kitchen' } },
            parsedMessage: parsedMessage(),
            send: vi.fn(),
            done: vi.fn(),
        });
        await getStateChangeHandler(clientEvents)({
            event: { entity_id: 'light.kitchen', new_state: null },
        });

        expect(comparatorService.getComparatorResult).toHaveBeenCalledWith(
            ComparatorType.Is,
            'off',
            undefined,
            TypedInputTypes.String,
            expect.objectContaining({ entity: undefined }),
        );
    });

    describe('when the timeout is building its output', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        it('ignores a matching entity change', async () => {
            const { done, eventHandler, finishOutput, message, send } =
                await startTimeoutBuildingOutput();

            await eventHandler(matchingEvent);
            await finishOutput();

            expect(send).toHaveBeenCalledTimes(1);
            expect(send).toHaveBeenCalledWith([null, message]);
            expect(done).toHaveBeenCalledTimes(1);
        });

        it('sends nothing and completes the input when reset', async () => {
            const { done, finishOutput, reset, send } =
                await startTimeoutBuildingOutput();

            await reset();
            await finishOutput();

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledTimes(1);
        });

        it('still sends when a reset is meant for a newer wait', async () => {
            const {
                done,
                finishOutput,
                message,
                onInput,
                parsedMessage,
                reset,
                send,
            } = await startTimeoutBuildingOutput();

            await onInput({
                message: { payload: { entity_id: 'light.kitchen' } },
                parsedMessage: parsedMessage('10'),
                send: vi.fn(),
                done: vi.fn(),
            });
            await reset();
            await finishOutput();

            expect(send).toHaveBeenCalledTimes(1);
            expect(send).toHaveBeenCalledWith([null, message]);
            expect(done).toHaveBeenCalledTimes(1);
        });

        it('lets a newer wait match after the previous timeout finishes', async () => {
            const {
                clientEvents,
                done,
                finishOutput,
                message,
                onInput,
                parsedMessage,
                send,
            } = await startTimeoutBuildingOutput();
            const newMessage = { payload: { entity_id: 'light.kitchen' } };
            const newSend = vi.fn();
            const newDone = vi.fn();
            await onInput({
                message: newMessage,
                parsedMessage: parsedMessage(),
                send: newSend,
                done: newDone,
            });
            const newEventHandler = getStateChangeHandler(clientEvents);

            await finishOutput();
            await newEventHandler(matchingEvent);

            expect(send).toHaveBeenCalledExactlyOnceWith([null, message]);
            expect(done).toHaveBeenCalledOnce();
            expect(newSend).toHaveBeenCalledExactlyOnceWith([newMessage, null]);
            expect(newDone).toHaveBeenCalledOnce();
        });
    });

    describe('reset', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        it('completes the waiting input without sending', async () => {
            const { done, reset, send } = await startWaitWithPendingOutput();
            const translate = vi.spyOn(RED, '_');

            await reset();
            await vi.runAllTimersAsync();

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledTimes(1);
            expect(done).toHaveBeenCalledWith();
            expect(translate).toHaveBeenCalledWith(
                'ha-wait-until.status.reset',
            );
        });
    });

    describe('when building the output fails', () => {
        beforeEach(() => {
            vi.useFakeTimers();
            const red = mockDeep<NodeAPI>();
            red._.mockImplementation((key: string) => key);
            setRED(red);
        });

        async function startWaitWithFailingOutput() {
            const error = new Error('output failed');
            const typedInputService = mock<TypedInputService>();
            typedInputService.getValue.mockRejectedValue(error);
            const comparatorService = mock<ComparatorService>();
            comparatorService.getComparatorResult.mockResolvedValue(true);
            const context = createTestContext(comparatorService, {
                outputProperties: [
                    {
                        property: 'result',
                        propertyType: 'msg',
                        value: '',
                        valueType: 'entityState',
                    },
                ],
                typedInputService,
            });
            const send = vi.fn();
            const done = vi.fn();

            await context.onInput({
                message: { payload: { entity_id: 'light.kitchen' } },
                parsedMessage: context.parsedMessage('1'),
                send,
                done,
            });

            return {
                ...context,
                done,
                error,
                eventHandler: getStateChangeHandler(context.clientEvents),
                send,
            };
        }

        it.each([
            {
                outcome: 'timeout',
                trigger: async () => {
                    await vi.advanceTimersByTimeAsync(1000);
                },
            },
            {
                outcome: 'match',
                trigger: async (
                    eventHandler: (evt: typeof matchingEvent) => unknown,
                ) => {
                    await eventHandler(matchingEvent);
                },
            },
        ])(
            'completes the input once with the error for a $outcome',
            async ({ trigger }) => {
                const { done, error, eventHandler, node, send } =
                    await startWaitWithFailingOutput();

                await trigger(eventHandler);
                const resetDone = vi.fn();
                node.emit('input', { reset: true }, vi.fn(), resetDone);
                await vi.waitFor(() => expect(resetDone).toHaveBeenCalled());

                expect(send).not.toHaveBeenCalled();
                expect(done).toHaveBeenCalledExactlyOnceWith(error);
            },
        );
    });

    describe('when a match is building its output', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        it('sends nothing and completes the input when reset', async () => {
            const { done, finishOutput, reset, send } =
                await startMatchBuildingOutput();

            await reset();
            await finishOutput();

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledTimes(1);
        });
    });

    describe('timed out output property', () => {
        beforeEach(() => {
            vi.useFakeTimers();
            const red = mockDeep<NodeAPI>();
            red.util.parseContextStore.mockImplementation((key) => ({
                key,
                store: undefined,
            }));
            red.util.setObjectProperty.mockImplementation(
                (message: any, key: string, value: unknown) => {
                    message[key] = value;
                    return true;
                },
            );
            setRED(red);
        });

        async function startWait() {
            const comparatorService = mock<ComparatorService>();
            comparatorService.getComparatorResult.mockResolvedValue(true);
            const context = createTestContext(comparatorService, {
                outputProperties: [
                    {
                        property: 'timedOut',
                        propertyType: 'msg',
                        value: '',
                        valueType: TypedInputTypes.TimedOut,
                    },
                ],
            });
            const send = vi.fn();
            const message = { payload: { entity_id: 'light.kitchen' } };
            await context.onInput({
                message,
                parsedMessage: context.parsedMessage('1'),
                send,
                done: vi.fn(),
            });

            return { ...context, message, send };
        }

        it('is false when the condition matches', async () => {
            const { clientEvents, message, send } = await startWait();

            await getStateChangeHandler(clientEvents)(matchingEvent);

            expect(send).toHaveBeenCalledWith([message, null]);
            expect(message).toHaveProperty('timedOut', false);
        });

        it('is true when the wait times out', async () => {
            const { message, send } = await startWait();

            await vi.advanceTimersByTimeAsync(1000);

            expect(send).toHaveBeenCalledWith([null, message]);
            expect(message).toHaveProperty('timedOut', true);
        });
    });

    describe('when a new input replaces a waiting input', () => {
        beforeEach(() => {
            vi.useFakeTimers();
            // InputError translates its message through RED._
            setRED(mockDeep<NodeAPI>());
        });

        it.each([
            [
                'throws',
                (evaluate: JSONataService['evaluate']) =>
                    vi
                        .mocked(evaluate)
                        .mockRejectedValue(
                            new InputError('invalid expression'),
                        ),
            ],
            [
                'returns an invalid timeout',
                (evaluate: JSONataService['evaluate']) =>
                    vi.mocked(evaluate).mockResolvedValue(-1),
            ],
        ])(
            'keeps the previous timeout when the new JSONata timeout %s',
            async (_, setupEvaluate) => {
                const jsonataService = mock<JSONataService>();
                setupEvaluate(jsonataService.evaluate);
                const { node, onInput, parsedMessage } = createTestContext(
                    mock<ComparatorService>(),
                    { jsonataService },
                );
                const firstMessage = {
                    payload: { entity_id: 'light.kitchen' },
                };
                const firstSend = vi.fn();
                const firstDone = vi.fn();
                await onInput({
                    message: firstMessage,
                    parsedMessage: parsedMessage('1'),
                    send: firstSend,
                    done: firstDone,
                });

                node.config.timeoutType = TypedInputTypes.JSONata;
                const secondDone = vi.fn();
                await expect(
                    onInput({
                        message: { payload: { entity_id: 'light.kitchen' } },
                        parsedMessage: parsedMessage('$timeout'),
                        send: vi.fn(),
                        done: secondDone,
                    }),
                ).rejects.toBeInstanceOf(InputError);

                await vi.advanceTimersByTimeAsync(1000);

                expect(firstSend).toHaveBeenCalledExactlyOnceWith([
                    null,
                    firstMessage,
                ]);
                expect(firstDone).toHaveBeenCalledOnce();
                expect(secondDone).not.toHaveBeenCalled();
            },
        );

        it('ignores a comparison that was started for the previous input', async () => {
            const comparisonResolvers: ((result: boolean) => void)[] = [];
            const comparatorService = mock<ComparatorService>();
            comparatorService.getComparatorResult.mockImplementation(
                () =>
                    new Promise((resolve) => comparisonResolvers.push(resolve)),
            );
            const { clientEvents, onInput, parsedMessage } =
                createTestContext(comparatorService);
            const firstSend = vi.fn();
            const firstDone = vi.fn();
            await onInput({
                message: { payload: { entity_id: 'light.kitchen' } },
                parsedMessage: parsedMessage(),
                send: firstSend,
                done: firstDone,
            });

            const eventHandler = getStateChangeHandler(clientEvents);
            const staleEvent = eventHandler(matchingEvent);

            const secondMessage = { payload: { entity_id: 'light.kitchen' } };
            const secondSend = vi.fn();
            const secondDone = vi.fn();
            await onInput({
                message: secondMessage,
                parsedMessage: parsedMessage('1'),
                send: secondSend,
                done: secondDone,
            });

            expect(comparisonResolvers).toHaveLength(1);
            comparisonResolvers[0](true);
            await staleEvent;

            // The replaced input was completed when the second one arrived;
            // the stale comparison must not complete it again.
            expect(firstSend).not.toHaveBeenCalled();
            expect(firstDone).toHaveBeenCalledOnce();
            expect(secondSend).not.toHaveBeenCalled();
            expect(secondDone).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(1000);

            expect(secondSend).toHaveBeenCalledExactlyOnceWith([
                null,
                secondMessage,
            ]);
            expect(secondDone).toHaveBeenCalledOnce();
            expect(firstSend).not.toHaveBeenCalled();
            expect(firstDone).toHaveBeenCalledOnce();
        });
    });

    describe('when checking the current state', () => {
        beforeEach(() => {
            vi.useFakeTimers();
            const red = mockDeep<NodeAPI>();
            red._.mockImplementation((key: string) => key);
            setRED(red);
        });

        const currentState = {
            entity_id: 'light.kitchen',
            state: 'off',
            attributes: {},
        };

        it('ends once with entity_not_found when the entity is missing', async () => {
            const context = createTestContext();
            vi.mocked(context.homeAssistant.websocket.getState).mockReturnValue(
                undefined,
            );
            const send = vi.fn();
            const done = vi.fn();

            await submitInput(context, {
                parsedMessage: parsedMessageWithCurrentState(context),
                send,
                done,
            });

            expect(done).toHaveBeenCalledOnce();
            expect(done.mock.calls[0][0]).toBeInstanceOf(InputError);
            expect(send).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(1000);

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledOnce();
        });

        it('sends nothing when a missing entity appears later and matches', async () => {
            const comparatorService = mock<ComparatorService>();
            comparatorService.getComparatorResult.mockResolvedValue(true);
            const context = createTestContext(comparatorService);
            vi.mocked(context.homeAssistant.websocket.getState).mockReturnValue(
                undefined,
            );
            const send = vi.fn();
            const done = vi.fn();

            await submitInput(context, {
                parsedMessage: parsedMessageWithCurrentState(context),
                send,
                done,
            });
            expect(done).toHaveBeenCalledOnce();

            vi.mocked(context.homeAssistant.websocket.getState).mockReturnValue(
                currentState,
            );
            const eventHandler =
                context.clientEvents.addListener.mock.calls.at(-1)?.[1];
            await eventHandler?.(matchingEvent);
            await vi.advanceTimersByTimeAsync(1000);

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledOnce();
        });

        it.each([
            {
                outcome: 'match',
                finish: async (
                    eventHandler: (evt: typeof matchingEvent) => unknown,
                ) => {
                    await eventHandler(matchingEvent);
                },
            },
            {
                outcome: 'timeout',
                finish: async () => {
                    await vi.advanceTimersByTimeAsync(1000);
                },
            },
        ])(
            'keeps the previous wait able to $outcome when the entity is missing',
            async ({ outcome, finish }) => {
                const comparatorService = mock<ComparatorService>();
                comparatorService.getComparatorResult.mockResolvedValue(true);
                const context = createTestContext(comparatorService);
                const firstMessage = {
                    payload: { entity_id: 'light.kitchen' },
                };
                const firstSend = vi.fn();
                const firstDone = vi.fn();
                await submitInput(context, {
                    message: firstMessage,
                    parsedMessage: context.parsedMessage('1'),
                    send: firstSend,
                    done: firstDone,
                });

                const secondSend = vi.fn();
                const secondDone = vi.fn();
                await submitInput(context, {
                    parsedMessage: parsedMessageWithCurrentState(context, '5'),
                    send: secondSend,
                    done: secondDone,
                });

                expect(secondDone).toHaveBeenCalledOnce();
                expect(secondDone.mock.calls[0][0]).toBeInstanceOf(InputError);
                expect(secondSend).not.toHaveBeenCalled();

                await finish(getStateChangeHandler(context.clientEvents));

                expect(firstSend).toHaveBeenCalledExactlyOnceWith(
                    outcome === 'match'
                        ? [firstMessage, null]
                        : [null, firstMessage],
                );
                expect(firstDone).toHaveBeenCalledOnce();
            },
        );

        it('ends once with the comparison error when the current state comparison throws', async () => {
            const error = new Error('comparison failed');
            const comparatorService = mock<ComparatorService>();
            comparatorService.getComparatorResult
                .mockRejectedValueOnce(error)
                .mockResolvedValue(true);
            const context = createTestContext(comparatorService);
            vi.mocked(context.homeAssistant.websocket.getState).mockReturnValue(
                currentState,
            );
            const send = vi.fn();
            const done = vi.fn();

            await submitInput(context, {
                parsedMessage: parsedMessageWithCurrentState(context),
                send,
                done,
            });

            expect(done).toHaveBeenCalledExactlyOnceWith(error);
            expect(send).not.toHaveBeenCalled();

            await getStateChangeHandler(context.clientEvents)(matchingEvent);
            await vi.advanceTimersByTimeAsync(1000);

            expect(
                comparatorService.getComparatorResult,
            ).toHaveBeenCalledOnce();
            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledOnce();
        });

        it('ignores a comparison error after a reset ended the wait', async () => {
            let rejectComparison: (e: unknown) => void = () => {};
            const comparatorService = mock<ComparatorService>();
            comparatorService.getComparatorResult.mockImplementationOnce(
                () =>
                    new Promise((_resolve, reject) => {
                        rejectComparison = reject;
                    }),
            );
            const context = createTestContext(comparatorService);
            vi.mocked(context.homeAssistant.websocket.getState).mockReturnValue(
                currentState,
            );
            const send = vi.fn();
            const done = vi.fn();

            const input = submitInput(context, {
                parsedMessage: parsedMessageWithCurrentState(context),
                send,
                done,
            });
            await vi.waitFor(() =>
                expect(
                    comparatorService.getComparatorResult,
                ).toHaveBeenCalledOnce(),
            );

            const resetDone = vi.fn();
            context.node.emit('input', { reset: true }, vi.fn(), resetDone);
            await vi.waitFor(() => expect(resetDone).toHaveBeenCalled());
            expect(done).toHaveBeenCalledExactlyOnceWith();

            rejectComparison(new Error('comparison failed'));
            await input;
            await vi.advanceTimersByTimeAsync(0);

            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(send).not.toHaveBeenCalled();
            expect(context.status.setFailed).not.toHaveBeenCalled();
        });

        it('ignores a comparison error after a newer input replaced the wait', async () => {
            let rejectComparison: (e: unknown) => void = () => {};
            const comparatorService = mock<ComparatorService>();
            comparatorService.getComparatorResult.mockImplementationOnce(
                () =>
                    new Promise((_resolve, reject) => {
                        rejectComparison = reject;
                    }),
            );
            const context = createTestContext(comparatorService);
            vi.mocked(context.homeAssistant.websocket.getState).mockReturnValue(
                currentState,
            );
            const firstSend = vi.fn();
            const firstDone = vi.fn();

            const firstInput = submitInput(context, {
                parsedMessage: parsedMessageWithCurrentState(context, '1'),
                send: firstSend,
                done: firstDone,
            });
            await vi.waitFor(() =>
                expect(
                    comparatorService.getComparatorResult,
                ).toHaveBeenCalledOnce(),
            );

            const secondMessage = {
                payload: { entity_id: 'light.kitchen' },
            };
            const secondSend = vi.fn();
            const secondDone = vi.fn();
            await submitInput(context, {
                message: secondMessage,
                parsedMessage: context.parsedMessage('2'),
                send: secondSend,
                done: secondDone,
            });
            expect(firstDone).toHaveBeenCalledExactlyOnceWith();
            expect(firstSend).not.toHaveBeenCalled();

            rejectComparison(new Error('comparison failed'));
            await firstInput;
            await vi.advanceTimersByTimeAsync(1000);

            expect(firstDone).toHaveBeenCalledExactlyOnceWith();
            expect(firstSend).not.toHaveBeenCalled();
            expect(secondSend).not.toHaveBeenCalled();
            expect(secondDone).not.toHaveBeenCalled();
            expect(context.status.setFailed).not.toHaveBeenCalled();

            await vi.advanceTimersByTimeAsync(1000);

            expect(secondSend).toHaveBeenCalledExactlyOnceWith([
                null,
                secondMessage,
            ]);
            expect(secondDone).toHaveBeenCalledOnce();
        });
    });
});
