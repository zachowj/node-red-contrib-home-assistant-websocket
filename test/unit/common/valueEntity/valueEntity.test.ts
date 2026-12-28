import { EventEmitter } from 'events';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../../../src/common/controllers/helpers';
import InputEntityIntegration from '../../../../src/common/integration/InputEntityIntegration';
import { IntegrationEvent } from '../../../../src/common/integration/Integration';
import InputService from '../../../../src/common/services/InputService';
import Status from '../../../../src/common/status/Status';
import { ValueRule } from '../../../../src/common/valueEntity/ValueRule';
import { TypedInputTypes, ValueIntegrationMode } from '../../../../src/const';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';
import numberRule from '../../../../src/nodes/number/numberRule';
import selectRule from '../../../../src/nodes/select/selectRule';
import textRule from '../../../../src/nodes/text/textRule';
import timeEntityRule from '../../../../src/nodes/time-entity/timeEntityRule';
import { NodeDone, NodeMessage, NodeSend } from '../../../../src/types/nodes';
import {
    setupControllerTestHarnessGlobals,
    setupTestRed,
} from '../../../helpers/controllerTestHarness';
import {
    createOutputControllerDeps,
    FakeOutputNode,
    outputProperty,
    setupOutputPropertiesRed,
} from '../../../helpers/outputPropertiesHarness';
import { valueEntityControllers } from '../../../helpers/valueEntity';

setupControllerTestHarnessGlobals();

/**
 * One value rule under test. To put another node on the module, add a case:
 * the scenarios below run against it unchanged.
 */
interface RuleCase {
    name: string;
    rule: ValueRule;
    /** Entity config in Home Assistant that the rule's valid inputs need */
    haConfig?: Record<string, unknown>;
    /** A valid input, and what the module sends to Home Assistant for it */
    valid: { input: unknown; sent: unknown };
    /** Inputs the rule accepts, with their entity config */
    accepts: {
        name: string;
        haConfig?: Record<string, unknown>;
        input: unknown;
        sent: unknown;
    }[];
    /** Inputs the rule rejects, and the error it reports */
    rejects: {
        name: string;
        haConfig?: Record<string, unknown>;
        input: unknown;
        error: string;
    }[];
    /** Values for the Listen scenario */
    listen: { value: unknown; previousValue: unknown };
    /** A value the Listen scenario ignores, if any */
    ignoredOnListen?: unknown;
}

const RULES: RuleCase[] = [
    {
        name: 'number',
        rule: numberRule,
        valid: { input: 5, sent: 5 },
        accepts: [
            {
                name: 'below a min of 0 becomes 0',
                haConfig: { min_value: 0 },
                input: -5,
                sent: 0,
            },
            {
                name: 'above a max of 0 becomes 0',
                haConfig: { max_value: 0 },
                input: 5,
                sent: 0,
            },
            { name: 'no limits', haConfig: {}, input: -5, sent: -5 },
            {
                name: 'empty limits',
                haConfig: { min_value: '', max_value: '' },
                input: -5,
                sent: -5,
            },
            {
                name: 'limits that are not numbers are ignored',
                haConfig: { min_value: 'low', max_value: 'high' },
                input: -5,
                sent: -5,
            },
        ],
        rejects: [NaN, Infinity, -Infinity, 'five'].map((input) => ({
            name: `${String(input)} is not a number`,
            input,
            error: 'ha-number.error.value_not_number',
        })),
        listen: { value: 5, previousValue: 3 },
        ignoredOnListen: NaN,
    },
    {
        name: 'select',
        rule: selectRule,
        haConfig: { options: ['a', 'b'] },
        valid: { input: 'a', sent: 'a' },
        accepts: [
            {
                name: 'another option',
                haConfig: { options: ['a', 'b'] },
                input: 'b',
                sent: 'b',
            },
        ],
        rejects: [
            {
                name: 'a value that is not an option',
                haConfig: { options: ['a', 'b'] },
                input: 'c',
                error: 'ha-select.error.invalid_value',
            },
            {
                name: 'any value when options are not set',
                haConfig: {},
                input: 'a',
                error: 'ha-select.error.invalid_value',
            },
            {
                name: 'any value when options is not a list',
                haConfig: { options: 'a' },
                input: 'a',
                error: 'ha-select.error.invalid_value',
            },
            {
                name: 'a number that is not an option',
                haConfig: { options: ['a', 'b'] },
                input: 1,
                error: 'ha-select.error.invalid_value',
            },
        ],
        listen: { value: 'b', previousValue: 'a' },
    },
    {
        name: 'text',
        rule: textRule,
        valid: { input: 'hello', sent: 'hello' },
        accepts: [
            { name: 'an empty string', input: '', sent: '' },
            {
                name: 'a value that matches the pattern',
                haConfig: { pattern: '^h' },
                input: 'hello',
                sent: 'hello',
            },
        ],
        rejects: [
            {
                name: 'null with no pattern',
                input: null,
                error: 'ha-text.error.value_null',
            },
            {
                name: 'null with a pattern that matches "null"',
                haConfig: { pattern: '.*' },
                input: null,
                error: 'ha-text.error.value_null',
            },
            {
                name: 'a value that does not match the pattern',
                haConfig: { pattern: '^h' },
                input: 'world',
                error: 'Pattern not matched',
            },
        ],
        listen: { value: 'new', previousValue: 'old' },
    },
    {
        name: 'time entity',
        rule: timeEntityRule,
        valid: { input: '12:30:00', sent: '12:30:00' },
        accepts: [
            { name: 'no seconds', input: '12:30', sent: '12:30:00' },
            { name: 'a one digit hour', input: '7:05', sent: '07:05:00' },
            { name: 'the last second', input: '23:59:59', sent: '23:59:59' },
        ],
        rejects: [
            '24:00',
            '12:60',
            '12:30:60',
            '12',
            '12:3',
            'noon',
            '',
            12,
        ].map((input) => ({
            name: `${JSON.stringify(input)} is not a time`,
            input,
            error: 'ha-time-entity.error.invalid_format',
        })),
        listen: { value: '12:30:00', previousValue: '11:00:00' },
    },
];

function createModule(
    { rule, haConfig = {} }: RuleCase,
    {
        mode = ValueIntegrationMode.Set,
        configOverrides = {},
        integrationState = {},
        entityHaConfig = haConfig,
        lastState,
    }: {
        mode?: string;
        configOverrides?: Record<string, unknown>;
        integrationState?: { isConnected?: boolean; isLoaded?: boolean };
        entityHaConfig?: Record<string, unknown>;
        lastState?: unknown;
    } = {},
) {
    const node = Object.assign(new EventEmitter(), {
        id: 'value_node',
        config: {
            mode,
            value: 'payload',
            valueType: TypedInputTypes.Message,
            outputProperties: [outputProperty(TypedInputTypes.Value)],
            ...configOverrides,
        },
        debug: vi.fn(),
        send: vi.fn(),
        status: vi.fn(),
        context: () => ({ flow: { get: vi.fn() }, global: { get: vi.fn() } }),
    });
    const entityConfigNode = Object.assign(new EventEmitter(), {
        state: { getLastPayload: () => ({ state: lastState }) },
    });
    const valueChange = vi.fn();
    entityConfigNode.on(IntegrationEvent.ValueChange, valueChange);
    const integration = mock<InputEntityIntegration>({
        isConnected: integrationState.isConnected ?? true,
        isIntegrationLoaded: integrationState.isLoaded ?? true,
    });
    integration.waitForIntegration.mockResolvedValue(
        integrationState.isLoaded ?? true,
    );
    integration.getEntityConfigNode.mockReturnValue(entityConfigNode as never);
    integration.getEntityHomeAssistantConfigValue.mockImplementation(
        (key) => entityHaConfig[key] as string | number | undefined,
    );
    integration.updateValue.mockResolvedValue(undefined);
    integration.updateAvailable.mockResolvedValue(undefined);
    const status = mock<Status>();
    const { Controller } = valueEntityControllers(rule);
    // eslint-disable-next-line no-new
    new Controller({
        node,
        status,
        inputService: new InputService({
            inputs: rule.inputs,
            nodeConfig: node.config as never,
            schema: rule.inputSchema,
        }),
        integration,
        ...createControllerDependencies(
            node as never,
            mock<HomeAssistant>({ integrationVersion: '5.1.0' }),
        ),
    });
    const inputHandler = node.listeners('input')[0] as (
        message: NodeMessage,
        send: NodeSend,
        done: NodeDone,
    ) => Promise<void>;

    return {
        integration,
        status,
        valueChange,
        async input(payload: unknown, extra: Record<string, unknown> = {}) {
            const done = vi.fn<NodeDone>();
            const send = vi.fn<NodeSend>();
            await inputHandler({ payload, ...extra }, send, done);
            return { done, send };
        },
    };
}

describe.each(RULES)('value entity module with the $name rule', (ruleCase) => {
    const { accepts, listen, rejects, rule, valid } = ruleCase;

    describe('Set', function () {
        it('sends the value, the previous value and the output', async function () {
            const { integration, input, status, valueChange } = createModule(
                ruleCase,
                { lastState: 'previous' },
            );

            const result = await input(valid.input);

            expect(integration.updateValue).toHaveBeenCalledExactlyOnceWith(
                valid.sent,
                true,
            );
            expect(valueChange).toHaveBeenCalledExactlyOnceWith(
                valid.sent,
                'previous',
            );
            expect(status.setSuccess).toHaveBeenCalledExactlyOnceWith(
                String(valid.sent),
            );
            expect(result.send).toHaveBeenCalledWith(
                expect.objectContaining({ payload: valid.input }),
            );
            expect(result.done).toHaveBeenCalledExactlyOnceWith();
        });

        it.each(accepts)(
            'sends an accepted value: $name',
            async function ({ haConfig, input: payload, sent }) {
                const { integration, input } = createModule(ruleCase, {
                    entityHaConfig: haConfig,
                });

                await input(payload);

                expect(integration.updateValue).toHaveBeenCalledExactlyOnceWith(
                    sent,
                    true,
                );
            },
        );

        it.each(rejects)(
            'rejects without sending: $name',
            async function ({ haConfig, input: payload, error }) {
                const { integration, input, valueChange } = createModule(
                    ruleCase,
                    { entityHaConfig: haConfig },
                );

                const { done } = await input(payload);

                expect(integration.updateValue).not.toHaveBeenCalled();
                expect(valueChange).not.toHaveBeenCalled();
                expect(done).toHaveBeenCalledExactlyOnceWith(
                    expect.objectContaining({ message: error }),
                );
            },
        );

        it('sets the unavailable status when Available is false', async function () {
            const { integration, input, status } = createModule(ruleCase, {
                configOverrides: { available: 'false', availableType: 'bool' },
            });

            await input(valid.input);

            expect(integration.updateValue).toHaveBeenCalledExactlyOnceWith(
                valid.sent,
                false,
            );
            expect(status.setUnavailable).toHaveBeenCalledOnce();
        });

        it('sends only Available when the message has no value', async function () {
            const { integration, input, status } = createModule(ruleCase, {
                configOverrides: {
                    value: 'value',
                    valueType: TypedInputTypes.Message,
                    available: 'false',
                    availableType: 'bool',
                },
            });

            const { done } = await input(undefined);

            expect(integration.updateValue).not.toHaveBeenCalled();
            expect(integration.updateAvailable).toHaveBeenCalledWith(false);
            expect(status.setUnavailable).toHaveBeenCalledOnce();
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it('fails with no connection when Home Assistant is disconnected', async function () {
            const { integration, input, status } = createModule(ruleCase, {
                integrationState: { isConnected: false },
            });

            const { done } = await input(valid.input);

            expect(integration.updateValue).not.toHaveBeenCalled();
            expect(status.setFailed).toHaveBeenCalledExactlyOnceWith(
                'no connection',
            );
            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ name: 'NoConnectionError' }),
            );
        });

        it('fails when the integration is not loaded', async function () {
            const { integration, input, status } = createModule(ruleCase, {
                integrationState: { isLoaded: false },
            });

            const { done } = await input(valid.input);

            expect(integration.updateValue).not.toHaveBeenCalled();
            expect(status.setFailed).toHaveBeenCalledExactlyOnceWith('error');
            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    message: 'Integration not loaded',
                }),
            );
        });
    });

    describe('Get', function () {
        it('outputs the last stored value', async function () {
            const module = createModule(ruleCase, {
                mode: ValueIntegrationMode.Get,
                lastState: valid.sent,
            });

            const result = await module.input(valid.input);

            expect(module.status.setSuccess).toHaveBeenCalledExactlyOnceWith(
                String(valid.sent),
            );
            expect(module.integration.updateValue).not.toHaveBeenCalled();
            expect(result.send).toHaveBeenCalledWith(
                expect.objectContaining({ out: valid.sent }),
            );
            expect(result.done).toHaveBeenCalledExactlyOnceWith();
        });

        it('shows the default success status when no value is stored', async function () {
            const { input, status } = createModule(ruleCase, {
                mode: ValueIntegrationMode.Get,
            });

            const { done } = await input(valid.input);

            expect(status.setSuccess).toHaveBeenCalledExactlyOnceWith(
                undefined,
            );
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it('completes the input with the error when getting the value fails', async function () {
            const { input, status } = createModule(ruleCase, {
                mode: ValueIntegrationMode.Get,
            });
            const error = new Error('status failed');
            status.setSuccess.mockImplementation(() => {
                throw error;
            });

            const { done } = await input(valid.input);

            expect(done).toHaveBeenCalledExactlyOnceWith(error);
        });
    });

    describe('unsupported mode', function () {
        it('reports the mode_not_supported error', async function () {
            const { integration, input } = createModule(ruleCase, {
                mode: 'unsupported',
            });

            const { done } = await input(valid.input);

            expect(integration.updateValue).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    message: 'Mode not supported',
                }),
            );
        });
    });

    describe('Listen', function () {
        beforeAll(setupOutputPropertiesRed);
        // later rules' Set scenarios need the translating RED back
        afterAll(setupTestRed);

        async function listen_(value: unknown, previousValue?: unknown) {
            const node = new FakeOutputNode({
                outputProperties: [
                    outputProperty(TypedInputTypes.Value, '', 'msg', 'value'),
                    outputProperty(
                        TypedInputTypes.PreviousValue,
                        '',
                        'msg',
                        'previous',
                    ),
                ],
            });
            const deps = createOutputControllerDeps(node);
            const { OutputController } = valueEntityControllers(rule);
            const controller = new OutputController(deps as never);
            await controller.onValueChange(
                value as never,
                previousValue as never,
            );
            return { node, status: deps.status };
        }

        it('sends the value and the previous value on a change', async function () {
            const { node, status } = await listen_(
                listen.value,
                listen.previousValue,
            );

            expect(node.send).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    value: listen.value,
                    previous: listen.previousValue,
                }),
            );
            expect(status.setSuccess).toHaveBeenCalledExactlyOnceWith(
                String(listen.value),
            );
        });

        if (ruleCase.ignoredOnListen !== undefined) {
            it('ignores a value that is not a usable value', async function () {
                const { node } = await listen_(ruleCase.ignoredOnListen);

                expect(node.send).not.toHaveBeenCalled();
            });
        }
    });
});
