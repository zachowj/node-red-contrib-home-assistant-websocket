import { afterEach, describe, expect, it, vi } from 'vitest';

import upgradeNotices from '../../../../src/common/services/UpgradeNotices';
import { RED } from '../../../../src/globals';
import { ClientEvent } from '../../../../src/homeAssistant/Websocket';
import waitUntilNode from '../../../../src/nodes/wait-until';
import {
    buildNode,
    closeAllNodes,
    createServer,
    fixtureConfig,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../../helpers/nodeHarness';

setupNodeHarnessGlobals();

const STATE_CHANGED = 'ha_events:state_changed';

function config(overrides: Record<string, any> = {}) {
    return fixtureConfig('wait-until', 'wait-until-default', {
        server: SERVER_ID,
        blockInputOverrides: false,
        timeout: '0',
        // These tests seed no entity state; they only check listener routing.
        checkCurrentState: false,
        ...overrides,
    });
}

async function waitFor(payload: Record<string, any>) {
    const { eventBus } = createServer();
    const node = buildNode(waitUntilNode, config());
    node.emit('input', { payload });
    await new Promise((resolve) => setImmediate(resolve));

    return {
        node,
        entityListeners: (entityId: string) =>
            eventBus.listenerCount(`${STATE_CHANGED}:${entityId}`),
        allListeners: () => eventBus.listenerCount(STATE_CHANGED),
    };
}

afterEach(async () => {
    await closeAllNodes();
});

describe('wait-until node input', function () {
    it('shows the translated error status for a negative payload timeout', async function () {
        createServer();
        const node = buildNode(waitUntilNode, config());
        node.emit('input', {
            payload: { entities: 'light.kitchen', timeout: -1 },
        });
        await new Promise((resolve) => setImmediate(resolve));

        expect(node.status).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringMatching(/^error\b/),
            }),
        );
    });

    it('shows the translated error status for a negative JSONata timeout', async function () {
        createServer();
        const prepare = vi.fn(() => ({ assign: vi.fn() }));
        const evaluate = vi.fn((_expression, _message, callback) =>
            callback(null, -1),
        );
        const previousPrepare = RED.util.prepareJSONataExpression;
        const previousEvaluate = RED.util.evaluateJSONataExpression;
        RED.util.prepareJSONataExpression = prepare as never;
        RED.util.evaluateJSONataExpression = evaluate as never;
        try {
            const node = buildNode(
                waitUntilNode,
                config({ timeout: '$timeout', timeoutType: 'jsonata' }),
            );
            node.emit('input', { payload: { entities: 'light.kitchen' } });
            await new Promise((resolve) => setImmediate(resolve));

            expect(node.status).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringMatching(/^error\b/),
                }),
            );
        } finally {
            RED.util.prepareJSONataExpression = previousPrepare;
            RED.util.evaluateJSONataExpression = previousEvaluate;
        }
    });

    it('waits for each entity in a list', async function () {
        const { entityListeners } = await waitFor({
            entities: ['light.kitchen', 'light.hall'],
        });

        expect(entityListeners('light.kitchen')).toBe(1);
        expect(entityListeners('light.hall')).toBe(1);
    });

    it.each([
        ['substring', 'kitchen'],
        ['regex', '^light\\.'],
    ])('watches every state change for a %s', async function (type, value) {
        const { allListeners, entityListeners } = await waitFor({
            entities: { [type]: [value] },
        });

        expect(allListeners()).toBe(1);
        expect(entityListeners('sensor.kitchen_temperature')).toBe(0);
    });

    it.each([
        ['a string', 'light.kitchen'],
        ['an array', ['light.kitchen']],
    ])('accepts payload.entities as %s', async function (_name, entities) {
        const { entityListeners } = await waitFor({ entities });

        expect(entityListeners('light.kitchen')).toBe(1);
    });

    it('fills in the selector lists that payload.entities leaves out', async function () {
        const { allListeners, entityListeners, node } = await waitFor({
            entities: { substring: ['kitchen'] },
        });

        expect(allListeners()).toBe(1);
        expect(entityListeners('sensor.kitchen_temperature')).toBe(0);
        expect(node.error).not.toHaveBeenCalled();
    });

    it('ignores message overrides when input overrides are blocked', async function () {
        const { eventBus } = createServer();
        const node = buildNode(
            waitUntilNode,
            config({ blockInputOverrides: true }),
        );
        node.emit('input', {
            payload: {
                entity_id: 'light.kitchen',
                entityId: 'light.kitchen',
                entityIdFilterType: 'exact',
            },
        });
        await new Promise((resolve) => setImmediate(resolve));

        expect(eventBus.listenerCount(`${STATE_CHANGED}:light.kitchen`)).toBe(
            0,
        );
        expect(
            eventBus.listenerCount(
                `${STATE_CHANGED}:sensor.kitchen_temperature`,
            ),
        ).toBe(1);
    });
});

describe('wait-until node listeners', function () {
    const settle = () => new Promise((resolve) => setImmediate(resolve));

    async function inputs(...entityIds: (string | string[])[]) {
        const { eventBus } = createServer();
        // Listeners that belong to the server config node, not to this one
        const serverErrorListeners = eventBus.listenerCount(ClientEvent.Error);
        const node = buildNode(waitUntilNode, config());
        for (const entityId of entityIds) {
            node.emit('input', {
                payload: { entities: entityId },
            });
            await settle();
        }

        return {
            eventBus,
            node,
            errorListeners: () =>
                eventBus.listenerCount(ClientEvent.Error) -
                serverErrorListeners,
            entityListeners: (entityId: string) =>
                eventBus.listenerCount(`${STATE_CHANGED}:${entityId}`),
        };
    }

    it.each([
        ['one input', ['light.kitchen']],
        ['several inputs', ['light.kitchen', 'light.hall', 'light.porch']],
    ])(
        'reports a connection error once after %s',
        async function (_name, entityIds) {
            const { errorListeners, eventBus, node } = await inputs(
                ...entityIds,
            );

            eventBus.emit(ClientEvent.Error, new Error('lost'));
            await settle();

            expect(node.error).toHaveBeenCalledExactlyOnceWith('lost');
            expect(errorListeners()).toBe(1);
        },
    );

    it("removes the previous wait's state listeners on a new input", async function () {
        const { entityListeners } = await inputs(
            ['light.kitchen', 'light.porch'],
            'light.hall',
        );

        expect(entityListeners('light.kitchen')).toBe(0);
        expect(entityListeners('light.porch')).toBe(0);
        expect(entityListeners('light.hall')).toBe(1);
    });

    it('removes every listener when the node closes', async function () {
        const { entityListeners, errorListeners, node } = await inputs(
            'light.kitchen',
            'light.hall',
        );

        node.emit('close', false, vi.fn());
        await settle();

        expect(entityListeners('light.hall')).toBe(0);
        expect(errorListeners()).toBe(0);
    });
});

describe('wait-until node watched entities', function () {
    const settle = () => new Promise((resolve) => setImmediate(resolve));

    function start(
        overrides: Record<string, any> = {},
        states: Record<string, string> = {},
    ) {
        const toEntity = (entityId: string, state: string) => ({
            entity_id: entityId,
            state,
            attributes: {},
        });
        const { eventBus } = createServer(
            Object.fromEntries(
                Object.entries(states).map(([id, state]) => [
                    id,
                    toEntity(id, state),
                ]),
            ),
        );
        const node = buildNode(
            waitUntilNode,
            config({
                conditions: {
                    condition: 'and',
                    conditions: [
                        {
                            condition: 'trigger_entity',
                            property: 'state',
                            operator: 'is',
                            values: [{ value: 'on', valueType: 'str' }],
                        },
                    ],
                },
                outputProperties: [
                    {
                        property: 'entity',
                        propertyType: 'msg',
                        value: '',
                        valueType: 'entity',
                    },
                ],
                ...overrides,
            }),
        );

        return {
            input: async (message: Record<string, any> = {}) => {
                const send = vi.fn();
                const done = vi.fn();
                node.emit('input', message, send, done);
                await settle();
                return { send, done };
            },
            // Emits on both topics, as the websocket client does
            change: async (entityId: string, state = 'on') => {
                const event = {
                    event_type: 'state_changed',
                    entity_id: entityId,
                    event: {
                        entity_id: entityId,
                        old_state: null,
                        new_state: toEntity(entityId, state),
                    },
                };
                eventBus.emit(STATE_CHANGED, event);
                eventBus.emit(`${STATE_CHANGED}:${entityId}`, event);
                await settle();
            },
        };
    }

    const lists = (
        entity: string[],
        substring: string[] = [],
        regex: string[] = [],
    ) => ({ entity, substring, regex });
    const matched = (entityId: string) => [
        expect.objectContaining({
            entity: expect.objectContaining({ entity_id: entityId }),
        }),
        null,
    ];
    const timedOut = (entity: unknown) => [
        null,
        expect.objectContaining({ entity }),
    ];

    it.each([
        ['configured', { entities: lists(['light.kitchen ']) }, {}],
        [
            'templated',
            { entities: lists(['{{ topic }}']) },
            { topic: ' light.kitchen\n' },
        ],
        [
            'from the message',
            { entities: lists(['light.hall']) },
            { payload: { entities: ' light.kitchen' } },
        ],
    ])(
        'matches an ID with a stray space, %s',
        async function (_name, overrides, message) {
            const { change, input } = start(overrides);
            const { done, send } = await input(message);

            await change('light.kitchen');

            expect(send).toHaveBeenCalledExactlyOnceWith(
                matched('light.kitchen'),
            );
            expect(done).toHaveBeenCalledExactlyOnceWith();
        },
    );

    it.each([
        ['regex', '^light\\.k'],
        ['substring', 'kitchen'],
    ])(
        'waits for a %s from the message over one configured entity with the current state check on',
        async function (type, value) {
            const { change, input } = start(
                { entities: lists(['light.hall']), checkCurrentState: true },
                { 'light.hall': 'on', 'light.kitchen': 'on' },
            );
            const { done, send } = await input({
                payload: { entities: { [type]: [value] } },
            });
            expect(done).not.toHaveBeenCalled();

            await change('light.kitchen');

            expect(send).toHaveBeenCalledExactlyOnceWith(
                matched('light.kitchen'),
            );
        },
    );

    it('checks the current state when the message narrows the list to one entity', async function () {
        const { input } = start(
            {
                entities: lists(['light.hall', 'light.porch']),
                checkCurrentState: true,
            },
            { 'light.kitchen': 'on' },
        );

        const found = await input({ payload: { entities: 'light.kitchen' } });
        const missing = await input({ payload: { entities: 'light.attic' } });

        expect(found.send).toHaveBeenCalledExactlyOnceWith(
            matched('light.kitchen'),
        );
        expect(missing.done).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: 'Entity (light.attic) could not be found',
            }),
        );
    });

    it.each([
        [
            'the entity when the message narrows the list to one',
            lists(['light.hall', 'light.porch']),
            { entities: 'light.kitchen ' },
            expect.objectContaining({ entity_id: 'light.kitchen' }),
        ],
        [
            'no entity when the message replaces the one entity with a regex',
            lists(['light.hall']),
            { entities: { regex: ['kitchen'] } },
            undefined,
        ],
        [
            'no entity when the message widens the list',
            lists(['light.hall']),
            { entities: ['light.hall', 'light.kitchen'] },
            undefined,
        ],
    ])(
        'has %s in the timeout output',
        async function (_name, entities, payload, expected) {
            const { input } = start(
                { entities, timeout: '10', timeoutUnits: 'milliseconds' },
                { 'light.hall': 'off', 'light.kitchen': 'off' },
            );

            const { send } = await input({ payload });
            await vi.waitFor(() => expect(send).toHaveBeenCalled());

            expect(send).toHaveBeenCalledExactlyOnceWith(timedOut(expected));
        },
    );

    const stateIs = (state: string) => ({
        condition: 'trigger_entity',
        property: 'state',
        operator: 'is',
        values: [{ value: state, valueType: 'str' }],
    });

    it.each([
        ['a tree', { condition: 'and', conditions: [stateIs('open')] }],
        ['a single condition', stateIs('open')],
        ['a list', [stateIs('open')]],
    ])(
        'replaces the saved conditions with %s',
        async function (_name, conditions) {
            const { change, input } = start({
                entities: lists(['cover.door']),
            });
            const { send } = await input({ payload: { conditions } });

            await change('cover.door', 'on');
            expect(send).not.toHaveBeenCalled();

            await change('cover.door', 'open');
            expect(send).toHaveBeenCalledExactlyOnceWith(matched('cover.door'));
        },
    );

    it('requires every condition of a list', async function () {
        const { change, input } = start({ entities: lists(['cover.door']) });
        const { send } = await input({
            payload: { conditions: [stateIs('open'), stateIs('closed')] },
        });

        await change('cover.door', 'open');

        expect(send).not.toHaveBeenCalled();
    });

    it('checks the current state with the message conditions', async function () {
        const { input } = start(
            { entities: lists(['cover.door']), checkCurrentState: true },
            { 'cover.door': 'open' },
        );

        const { send } = await input({
            payload: { conditions: stateIs('open') },
        });

        expect(send).toHaveBeenCalledExactlyOnceWith(matched('cover.door'));
    });

    it('reads other entities for an entity condition', async function () {
        const { change, input } = start(
            { entities: lists(['cover.door']) },
            { 'binary_sensor.window': 'off' },
        );
        const { send } = await input({
            payload: {
                conditions: {
                    ...stateIs('off'),
                    condition: 'entity',
                    entity: 'binary_sensor.window',
                },
            },
        });

        await change('cover.door');

        expect(send).toHaveBeenCalledExactlyOnceWith(matched('cover.door'));
    });

    it('compiles a JSONata expression from the message before waiting', async function () {
        const previous = RED.util.prepareJSONataExpression;
        const prepare = vi.fn(() => {
            throw new Error('Syntax error');
        });
        RED.util.prepareJSONataExpression = prepare as never;
        try {
            const { input } = start({ entities: lists(['cover.door']) });

            const { done } = await input({
                payload: {
                    conditions: { condition: 'jsonata', expression: 'bad(' },
                },
            });

            expect(prepare).toHaveBeenCalledWith('bad(', expect.anything());
            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    message:
                        'Invalid value for msg.payload.conditions.expression',
                }),
            );
        } finally {
            RED.util.prepareJSONataExpression = previous;
        }
    });

    it('keeps the previous wait when the message conditions are invalid', async function () {
        const { change, input } = start({ entities: lists(['cover.door']) });
        const previous = await input();

        const failed = await input({
            payload: { conditions: { ...stateIs('on'), operator: 'nope' } },
        });
        await change('cover.door');

        expect(failed.done).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: 'Invalid value for msg.payload.conditions.operator',
            }),
        );
        expect(previous.send).toHaveBeenCalledExactlyOnceWith(
            matched('cover.door'),
        );
    });

    it('ignores message conditions when input overrides are blocked', async function () {
        const { change, input } = start({
            entities: lists(['cover.door']),
            blockInputOverrides: true,
        });
        const { send } = await input({
            payload: { conditions: stateIs('open'), comparator: 'is' },
        });

        await change('cover.door');

        expect(send).toHaveBeenCalledExactlyOnceWith(matched('cover.door'));
    });

    it('ignores a template that renders blank beside other entries', async function () {
        const { change, input } = start({
            entities: lists(['{{ topic }}'], ['kitchen']),
        });
        const { done, send } = await input();

        await change('light.hall');
        expect(send).not.toHaveBeenCalled();
        expect(done).not.toHaveBeenCalled();

        await change('light.kitchen');
        expect(send).toHaveBeenCalledExactlyOnceWith(matched('light.kitchen'));
    });

    // A cleared entry is '', and one that was never set is undefined, or null
    // once the flow is saved
    const blanks = ['', undefined, null] as string[];

    it.each([
        [
            'the config',
            {
                entities: lists(
                    [...blanks, 'light.kitchen'],
                    [...blanks, 'porch'],
                    [...blanks, 'attic$'],
                ),
            },
            {},
        ],
        [
            'the message',
            {},
            {
                payload: {
                    entities: lists(
                        [...blanks, 'light.kitchen'],
                        [...blanks, 'porch'],
                        [...blanks, 'attic$'],
                    ),
                },
            },
        ],
    ])(
        'ignores blank entries from %s',
        async function (_name, overrides, message) {
            const { change, input } = start(overrides);
            const { done, send } = await input(message);

            await change('light.hall');
            expect(send).not.toHaveBeenCalled();
            expect(done).not.toHaveBeenCalled();

            await change('light.kitchen');
            expect(send).toHaveBeenCalledExactlyOnceWith(
                matched('light.kitchen'),
            );
            expect(done).toHaveBeenCalledExactlyOnceWith();
        },
    );

    it.each([
        ['the config', { entities: lists(blanks, blanks, blanks) }, {}],
        [
            'the message',
            {},
            { payload: { entities: lists(blanks, blanks, blanks) } },
        ],
        ['a blank message string', {}, { payload: { entities: '' } }],
        [
            'an old node that never had an entity',
            { entities: undefined, entityIdFilterType: 'exact', version: 2 },
            {},
        ],
    ])(
        'asks for an entity when only blanks come from %s',
        async function (_name, overrides, message) {
            const { input } = start(overrides);

            const { done } = await input(message);

            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    message: 'At least one entity must be provided',
                }),
            );
        },
    );

    it.each([
        [
            'a template that renders blank',
            {},
            'At least one entity must be provided',
        ],
        [
            'an invalid regex',
            { payload: { entities: { regex: ['light['] } } },
            'Invalid regex: light[',
        ],
        [
            'invalid regexes beside a valid entry',
            {
                payload: {
                    entities: { entity: ['light.a'], regex: ['light[', '('] },
                },
            },
            'Invalid regex: light[, (',
        ],
        [
            'a missing entity',
            { topic: 'light.attic' },
            'Entity (light.attic) could not be found',
        ],
    ])(
        'fails once for %s and leaves the previous wait running',
        async function (_name, message, error) {
            const { change, input } = start({
                entities: lists(['{{ topic }}']),
            });
            const previous = await input({ topic: 'light.kitchen' });

            const failed = await input({
                ...message,
                payload: {
                    checkCurrentState: true,
                    ...(message as Record<string, any>).payload,
                },
            });
            expect(previous.done).not.toHaveBeenCalled();
            await change('light.kitchen');

            expect(failed.done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ message: error }),
            );
            expect(failed.send).not.toHaveBeenCalled();
            expect(previous.send).toHaveBeenCalledExactlyOnceWith(
                matched('light.kitchen'),
            );
            expect(previous.done).toHaveBeenCalledExactlyOnceWith();
        },
    );
});

describe('wait-until node old inputs', function () {
    const settle = () => new Promise((resolve) => setImmediate(resolve));

    const leaf = (overrides: Record<string, any> = {}) => ({
        condition: 'trigger_entity',
        state: 'new',
        property: 'state',
        operator: 'is',
        values: [{ value: 'on', valueType: 'str' }],
        ...overrides,
    });
    const all = (...conditions: unknown[]) => ({
        condition: 'and',
        conditions,
    });

    function start(overrides: Record<string, any> = {}) {
        const { eventBus } = createServer();
        const node = buildNode(
            waitUntilNode,
            config({ conditions: all(leaf()), ...overrides }),
        );

        return {
            node,
            input: async (payload: Record<string, any>) => {
                const send = vi.fn();
                const done = vi.fn();
                node.emit('input', { payload }, send, done);
                await settle();
                return { send, done };
            },
            listeners: (entityId: string) =>
                eventBus.listenerCount(`${STATE_CHANGED}:${entityId}`),
            allListeners: () => eventBus.listenerCount(STATE_CHANGED),
            change: async (
                state: string,
                attributes: Record<string, unknown> = {},
                entityId = 'sensor.kitchen_temperature',
            ) => {
                const event = {
                    entity_id: entityId,
                    event: {
                        entity_id: entityId,
                        old_state: null,
                        new_state: {
                            entity_id: entityId,
                            state,
                            attributes,
                        },
                    },
                };
                eventBus.emit(`${STATE_CHANGED}:${entityId}`, event);
                await settle();
            },
        };
    }

    it.each([
        ['entity_id', { entity_id: 'light.hall' }, 'light.hall'],
        ['entityId', { entityId: 'light.hall' }, 'light.hall'],
        [
            'entityId over entity_id',
            { entityId: 'light.hall', entity_id: 'light.porch' },
            'light.hall',
        ],
        [
            'a list',
            { entityId: ['light.hall'], entityIdFilterType: 'list' },
            'light.hall',
        ],
    ])('waits for payload.%s', async function (_name, payload, entityId) {
        const { input, listeners } = start();
        const { done } = await input(payload);

        expect(done).not.toHaveBeenCalled();
        expect(listeners(entityId)).toBe(1);
        expect(listeners('sensor.kitchen_temperature')).toBe(0);
        expect(listeners('light.porch')).toBe(0);
    });

    it.each(['substring', 'regex'])(
        'waits for a %s from payload.entityIdFilterType',
        async function (entityIdFilterType) {
            const { input, allListeners } = start();

            await input({ entityId: 'hall', entityIdFilterType });

            expect(allListeners()).toBe(1);
        },
    );

    it('lets payload.entities win over the old entity keys', async function () {
        const { input, listeners } = start();

        await input({ entities: 'light.hall', entity_id: 'light.porch' });

        expect(listeners('light.hall')).toBe(1);
        expect(listeners('light.porch')).toBe(0);
    });

    it.each([
        ['entities', { entities: 'light.hall', entityId: 5 }],
        ['entities', { entities: 'light.hall', entityIdFilterType: 'other' }],
        ['conditions', { conditions: leaf(), comparator: 'other' }],
        ['conditions', { conditions: leaf(), value: null }],
    ])(
        'does not validate the old keys that payload.%s wins over',
        async function (_name, payload) {
            const { input, node } = start();
            const { done } = await input(payload);

            expect(done).not.toHaveBeenCalled();
            expect(node.warn).toHaveBeenCalledOnce();
        },
    );

    it.each([
        [{ entity_id: 'light.hall' }, ['input-wait-until-entity']],
        [{ value: 'off' }, ['input-wait-until-comparison']],
        [
            { entityId: 'light.hall', comparator: 'is' },
            ['input-wait-until-entity', 'input-wait-until-comparison'],
        ],
        [{ entities: 'light.hall' }, []],
    ])('lists the node for %o', async function (payload, notices) {
        const record = vi
            .spyOn(upgradeNotices, 'recordInput')
            .mockResolvedValue();
        const { input, node } = start();

        await input(payload);

        expect(record.mock.calls).toEqual(
            notices.map((notice) => [node, notice]),
        );
        record.mockRestore();
    });

    it('warns once that the old entity inputs are deprecated', async function () {
        const { input, node } = start();

        await input({ entity_id: 'light.hall' });
        await input({ entityId: 'light.hall' });

        expect(node.warn).toHaveBeenCalledExactlyOnceWith(
            expect.stringMatching(/2\.0.*msg\.payload\.entities/s),
        );
    });

    it('compares payload.property, comparator, value and valueType', async function () {
        const { input, change } = start();
        const { send, done } = await input({
            property: 'attributes.level',
            comparator: 'gt',
            value: 20,
            valueType: 'num',
        });

        await change('on', { level: 10 });
        expect(send).not.toHaveBeenCalled();
        await change('off', { level: 30 });

        expect(send).toHaveBeenCalledOnce();
        expect(done).toHaveBeenCalledExactlyOnceWith();
    });

    it('compares the way conditions do', async function () {
        const { input, change } = start();
        // 0.89.x compared the two as strings, ignoring the value type
        const { send } = await input({
            property: 'state',
            comparator: 'includes',
            value: 'open, opening',
            valueType: 'str',
        });

        await change('open');

        expect(send).toHaveBeenCalledOnce();
    });

    it.each([
        ['value', { value: 'off' }, 'off'],
        ['comparator', { comparator: 'is_not' }, 'off'],
        ['property', { property: 'attributes.mode' }, 'unused'],
        ['valueType', { valueType: 'str' }, 'on'],
    ])(
        "takes what payload.%s leaves out from the node's one condition",
        async function (_name, payload, passing) {
            const { input, change } = start();
            const { send } = await input(payload);

            await change(passing, { mode: 'on' });

            expect(send).toHaveBeenCalledOnce();
        },
    );

    it('takes a negated regex from the upgraded node', async function () {
        const { input, change } = start({
            conditions: all({
                condition: 'not',
                conditions: [
                    leaf({
                        operator: 'regex',
                        values: [{ value: '^o', valueType: 'str' }],
                    }),
                ],
            }),
        });
        const { send } = await input({ property: 'attributes.mode' });

        await change('on', { mode: 'on' });
        expect(send).not.toHaveBeenCalled();
        await change('on', { mode: 'away' });

        expect(send).toHaveBeenCalledOnce();
    });

    it.each([
        ['is_true', 'on', 'off'],
        ['is_false', 'off', 'on'],
    ])(
        'takes %s from the node as a HA boolean',
        async function (operator, passing, failing) {
            const { input, change } = start({
                conditions: all(leaf({ operator, values: [] })),
            });
            const { send } = await input({ property: 'state', value: '' });

            await change(failing);
            expect(send).not.toHaveBeenCalled();
            await change(passing);

            expect(send).toHaveBeenCalledOnce();
        },
    );

    it.each([
        ['a regex', false, 'on', 'away'],
        ['a negated regex', true, 'away', 'on'],
    ])(
        "takes a new value into the node's %s",
        async function (_name, negated, passing, failing) {
            const regex = leaf({
                operator: 'regex',
                values: [{ value: '^x', valueType: 'str' }],
            });
            const { input, change } = start({
                conditions: all(
                    negated ? { condition: 'not', conditions: [regex] } : regex,
                ),
            });
            const { send } = await input({ value: '^o' });

            await change(failing);
            expect(send).not.toHaveBeenCalled();
            await change(passing);

            expect(send).toHaveBeenCalledOnce();
        },
    );

    it('takes an expression with the jsonata comparator', async function () {
        const previousPrepare = RED.util.prepareJSONataExpression;
        const previous = RED.util.evaluateJSONataExpression;
        const prepare = vi.fn(() => ({ assign: vi.fn() }));
        RED.util.prepareJSONataExpression = prepare as never;
        RED.util.evaluateJSONataExpression = vi.fn(
            (_expression, _message, callback) => callback(null, true),
        ) as never;
        try {
            const { input, change } = start();
            const { send } = await input({
                comparator: 'jsonata',
                value: 'expression',
            });

            await change('anything');

            expect(prepare).toHaveBeenCalledWith(
                'expression',
                expect.anything(),
            );
            expect(send).toHaveBeenCalledOnce();
        } finally {
            RED.util.prepareJSONataExpression = previousPrepare;
            RED.util.evaluateJSONataExpression = previous;
        }
    });

    it('passes a blank expression with the jsonata comparator', async function () {
        const { input, change } = start();
        const { send } = await input({ comparator: 'jsonata', value: '' });

        await change('anything');

        expect(send).toHaveBeenCalledOnce();
    });

    it.each([
        ['no condition', all()],
        ['two conditions', all(leaf(), leaf({ property: 'attributes.mode' }))],
        [
            'a JSONata condition',
            all({ condition: 'jsonata', expression: 'true' }),
        ],
        ['a disabled condition', all(leaf({ enabled: false }))],
        ['a negated condition', { condition: 'not', conditions: [leaf()] }],
        [
            'a negated comparison other than a regex',
            all({ condition: 'not', conditions: [leaf()] }),
        ],
        [
            'a disabled negated regex',
            all({
                condition: 'not',
                enabled: false,
                conditions: [leaf({ operator: 'regex' })],
            }),
        ],
    ])(
        'gives an error for some of the four keys on a node with %s',
        async function (_name, conditions) {
            const { input, listeners } = start({ conditions });
            const { done } = await input({ value: 'off' });

            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    message: expect.stringContaining(
                        'Use msg.payload.conditions instead',
                    ),
                }),
            );
            expect(listeners('sensor.kitchen_temperature')).toBe(0);
        },
    );

    it('lets payload.conditions win over the old comparison keys', async function () {
        const { input, change } = start({ conditions: all() });
        const { send } = await input({
            value: 'off',
            conditions: leaf(),
        });

        await change('on');

        expect(send).toHaveBeenCalledOnce();
    });

    it('warns once that the old comparison inputs are deprecated', async function () {
        const { input, node } = start();

        await input({ value: 'off' });
        await input({ value: 'on' });

        expect(node.warn).toHaveBeenCalledExactlyOnceWith(
            expect.stringMatching(/2\.0.*msg\.payload\.conditions/s),
        );
    });

    it('ignores the old inputs when input overrides are blocked', async function () {
        const { input, listeners, node } = start({
            blockInputOverrides: true,
        });

        await input({ entity_id: 'light.hall', value: 'off' });

        expect(listeners('light.hall')).toBe(0);
        expect(listeners('sensor.kitchen_temperature')).toBe(1);
        expect(node.warn).not.toHaveBeenCalled();
    });
});
