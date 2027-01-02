import jsonata, { Expression } from 'jsonata';
import { Node, NodeAPI, NodeContext } from 'node-red';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, MockProxy } from 'vitest-mock-extended';

import { evaluateConditions } from '../../../../src/common/conditions/evaluateConditions';
import {
    Condition,
    ConditionGroup,
    Operator,
} from '../../../../src/common/conditions/types';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TypedInputService from '../../../../src/common/services/TypedInputService';
import { setRED } from '../../../../src/globals';
import { HassEntity } from '../../../../src/types/home-assistant';
import { NodeMessage } from '../../../../src/types/nodes';

const flow = new Map<string, unknown>();
const global = new Map<string, unknown>();
const states: Record<string, unknown> = {};

let node: MockProxy<Node>;

beforeAll(() => {
    const RED = mock<NodeAPI>();
    setRED(RED);
    RED._ = vi.fn((key: string) => key) as unknown as NodeAPI['_'];
    RED.util.parseContextStore = vi.fn((key: string) => ({ key })) as any;
    // Like Node-RED's, it throws a TypeError when a parent isn't set
    RED.util.getMessageProperty = vi.fn((msg: any, path: string) =>
        path.split('.').reduce((value, key) => value[key], msg),
    ) as any;
    RED.util.prepareJSONataExpression = vi.fn((expr: string) =>
        jsonata(expr),
    ) as any;
    RED.util.evaluateJSONataExpression = vi.fn(
        (
            expr: Expression,
            msg: unknown,
            done: (err: Error | null, result?: unknown) => void,
        ) => {
            try {
                done(null, expr.evaluate(msg));
            } catch (err) {
                done(err as Error);
            }
        },
    ) as any;
});

beforeEach(() => {
    flow.clear();
    global.clear();
    for (const key of Object.keys(states)) delete states[key];
    node = mock<Node>();
    node.context.mockReturnValue({
        flow: { get: (key: string) => flow.get(key) },
        global: { get: (key: string) => global.get(key) },
    } as unknown as NodeContext);
});

function entity(state: unknown, attributes: Record<string, unknown> = {}) {
    return {
        entity_id: 'sensor.trigger',
        state,
        attributes,
    } as unknown as HassEntity;
}

interface Subject {
    entity?: HassEntity | null;
    prevEntity?: HassEntity | null;
    message?: NodeMessage;
}

function evaluate(
    root: ConditionGroup | undefined,
    {
        entity: current = entity('on'),
        prevEntity = entity('off'),
        message,
    }: Subject = {},
    haBooleans = ['y', 'yes', 'true', 'On', 'home', 'open'],
) {
    const jsonataService = new JSONataService({ node });
    const typedInputService = new TypedInputService({
        nodeConfig: {},
        context: new NodeRedContextService(node),
        jsonata: jsonataService,
    });

    return evaluateConditions(root, {
        node,
        entity: current,
        prevEntity,
        message,
        getState: (entityId) => states[entityId] as HassEntity | undefined,
        haBooleans,
        jsonataService,
        typedInputService,
    });
}

const and = (...conditions: Condition[]): ConditionGroup => ({
    condition: 'and',
    conditions,
});

function leaf(
    operator: Operator,
    values: (string | [string, string])[] = [],
    extra: Record<string, unknown> = {},
): Condition {
    return {
        condition: 'trigger_entity',
        state: 'new',
        property: 'state',
        operator,
        values: values.map((v) =>
            typeof v === 'string'
                ? { value: v, valueType: 'str' }
                : { value: v[0], valueType: v[1] },
        ),
        ...extra,
    } as Condition;
}

describe('evaluateConditions', () => {
    describe('trigger_entity', () => {
        it('passes when there is no root', async () => {
            await expect(evaluate(undefined)).resolves.toBe(true);
        });

        it('tests the new state of the triggering entity', async () => {
            await expect(evaluate(and(leaf('is', ['on'])))).resolves.toBe(true);
            await expect(evaluate(and(leaf('is', ['off'])))).resolves.toBe(
                false,
            );
        });

        it('tests the old state of the triggering entity', async () => {
            await expect(
                evaluate(and(leaf('is', ['off'], { state: 'old' }))),
            ).resolves.toBe(true);
        });

        it('reads any property path of the entity', async () => {
            const root = and(
                leaf('is', [['120', 'num']], {
                    property: 'attributes.brightness',
                }),
            );

            await expect(
                evaluate(root, { entity: entity('on', { brightness: 120 }) }),
            ).resolves.toBe(true);
        });
    });

    describe('a looked up list', () => {
        it.each<[Operator, string, boolean]>([
            ['in', 'b', true],
            ['in', 'c', false],
            ['not_in', 'b', false],
            ['not_in', 'c', true],
        ])(
            'matches %s against each item of %s',
            async (operator, state, result) => {
                flow.set('list', ['a', 'b']);

                await expect(
                    evaluate(and(leaf(operator, [['list', 'flow']])), {
                        entity: entity(state),
                    }),
                ).resolves.toBe(result);
            },
        );
    });

    describe('a looked up text', () => {
        it.each<[Operator, string, boolean]>([
            ['in', 'lock', true],
            ['in', 'open', false],
            ['not_in', 'lock', false],
            ['not_in', 'open', true],
        ])(
            'matches a part of it for %s with state %s',
            async (operator, state, result) => {
                flow.set('text', 'unlocked');

                await expect(
                    evaluate(and(leaf(operator, [['text', 'flow']])), {
                        entity: entity(state),
                    }),
                ).resolves.toBe(result);
            },
        );

        it('still needs a whole item for typed text', async () => {
            await expect(
                evaluate(and(leaf('in', ['unlocked'])), {
                    entity: entity('lock'),
                }),
            ).resolves.toBe(false);
        });
    });

    describe('groups', () => {
        const pass = leaf('is', ['on']);
        const fail = leaf('is', ['off']);
        const off = { enabled: false };
        const group = (
            condition: ConditionGroup['condition'],
            ...conditions: Condition[]
        ): ConditionGroup => ({ condition, conditions });

        it.each([
            ['and of passes', group('and', pass, pass), true],
            ['and with a fail', group('and', pass, fail), false],
            ['or with a pass', group('or', fail, pass), true],
            ['or of fails', group('or', fail, fail), false],
            ['not of fails', group('not', fail, fail), true],
            ['not with a pass', group('not', fail, pass), false],
            ['an empty root', group('and'), true],
            ['an empty or root', group('or'), true],
            ['an empty not root', group('not'), true],
            ['nested groups', group('or', fail, group('and', pass)), true],
            [
                'an empty group, skipped by its parent',
                group('or', group('and'), fail),
                false,
            ],
            ['not around an empty group', group('not', group('or')), true],
            [
                'a group of disabled children, skipped',
                group('or', group('and', { ...pass, ...off }), fail),
                false,
            ],
            ['a disabled leaf', group('and', pass, { ...fail, ...off }), true],
            [
                'a disabled subtree',
                group('and', pass, { ...group('and', fail), ...off }),
                true,
            ],
            ['a disabled root', { ...group('and', fail), ...off }, true],
        ])('%s', async (_, root, expected) => {
            await expect(evaluate(root)).resolves.toBe(expected);
        });
    });

    describe('operators', () => {
        const num = (v: string): [string, string] => [v, 'num'];

        it.each<[unknown, Operator, (string | [string, string])[], boolean]>([
            ['5', 'is', [num('5')], true],
            ['5.0', 'is', [num('5')], true],
            ['five', 'is', [num('5')], false],
            [5, 'is', ['5'], false],
            ['on', 'is_not', ['off'], true],
            ['on', 'is_not', ['on'], false],
            ['five', 'is_not', [num('5')], true],
            [true, 'is', [['true', 'bool']], true],
            ['b', 'in', ['a', 'b'], true],
            ['c', 'in', ['a', 'b'], false],
            ['2', 'in', [num('1'), num('2')], true],
            ['c', 'not_in', ['a', 'b'], true],
            ['b', 'not_in', ['a', 'b'], false],
            ['10', 'gt', ['9'], true],
            ['9', 'gt', ['9'], false],
            ['9', 'gte', ['9'], true],
            ['8', 'lt', ['9'], true],
            ['9', 'lte', ['9'], true],
            ['unavailable', 'gt', ['0'], false],
            ['unavailable', 'lt', ['0'], false],
            ['5', 'gt', ['abc'], false],
            ['Infinity', 'gt', ['0'], false],
            ['1', 'lt', ['Infinity'], false],
            ['1', 'between', ['1', '3'], true],
            ['3', 'between', ['1', '3'], true],
            ['4', 'between', ['1', '3'], false],
            ['2', 'between', ['1', 'abc'], false],
            ['unknown', 'between', ['1', '3'], false],
            ['kitchen light', 'contains', ['chen'], true],
            [1234, 'contains', ['23'], true],
            ['kitchen', 'contains', [''], false],
            ['kitchen light', 'does_not_contain', ['bath'], true],
            ['kitchen light', 'does_not_contain', ['chen'], false],
            [['kitchen', 'hall'], 'does_not_contain', ['chen'], false],
            ['kitchen', 'does_not_contain', [''], false],
            [null, 'is_null', [], true],
            ['', 'is_null', [], false],
            ['unknown', 'is_null', [], false],
            ['unavailable', 'is_null', [], false],
            [0, 'is_null', [], false],
            [null, 'is_not_null', [], false],
            ['', 'is_not_null', [], true],
            ['kitchen', 'starts_with', ['kit'], true],
            ['kitchen', 'starts_with', ['chen'], false],
            ['kitchen', 'starts_with', [''], false],
            ['kitchen', 'ends_with', ['chen'], true],
            ['kitchen', 'ends_with', ['kit'], false],
            ['kitchen', 'ends_with', [''], false],
            ['kitchen', 'regex', [''], false],
            ['sensor_42', 'regex', ['^sensor_\\d+$'], true],
            ['Sensor', 'regex', ['^sensor'], false],
            [42, 'regex', ['^4'], true],
            [true, 'is_true', [], true],
            ['on', 'is_true', [], true],
            ['YES', 'is_true', [], true],
            ['off', 'is_true', [], false],
            [false, 'is_true', [], false],
            ['off', 'is_false', [], true],
            ['On', 'is_false', [], false],
            ['unavailable', 'is_false', [], true],
        ])('%j %s %j is %s', async (state, operator, values, expected) => {
            await expect(
                evaluate(and(leaf(operator, values)), {
                    entity: entity(state),
                }),
            ).resolves.toBe(expected);
        });

        it.each(['flow', 'global'])(
            'fails regex on an unset %s value',
            async (type) => {
                await expect(
                    evaluate(and(leaf('regex', [['unset', type]]))),
                ).resolves.toBe(false);
            },
        );

        it('compares against values resolved by their own type', async () => {
            flow.set('limit', '10');
            global.set('name', 'on');
            const prevEntity = entity('off', { max: 30 });

            await expect(
                evaluate(
                    and(
                        leaf('is', [['name', 'global']]),
                        leaf('gt', [['attributes.level', 'entity']], {
                            property: 'attributes.max',
                        }),
                        leaf('lt', [['attributes.max', 'prevEntity']], {
                            property: 'attributes.level',
                        }),
                        leaf('gt', [['limit', 'flow']], {
                            property: 'attributes.max',
                        }),
                        leaf('is', [['$entity().state', 'jsonata']]),
                    ),
                    {
                        entity: entity('on', { max: 50, level: 20 }),
                        prevEntity,
                    },
                ),
            ).resolves.toBe(true);
        });
    });

    describe('cast', () => {
        it.each<[unknown, string, Operator, [string, string], boolean]>([
            ['5', 'number', 'is', ['5', 'str'], false],
            [5, 'string', 'is', ['5', 'str'], true],
            ['false', 'boolean', 'is', ['false', 'bool'], true],
            ['idle', 'boolean', 'is', ['false', 'bool'], true],
            ['Home', 'ha_boolean', 'is', ['true', 'bool'], true],
            ['idle', 'ha_boolean', 'is', ['false', 'bool'], true],
        ])(
            'casts %j to %s before %s %j',
            async (state, cast, operator, value, expected) => {
                await expect(
                    evaluate(and(leaf(operator, [value], { cast })), {
                        entity: entity(state),
                    }),
                ).resolves.toBe(expected);
            },
        );

        it('casts to ha_boolean by the server list alone', async () => {
            const root = and(
                leaf('is', [['false', 'bool']], { cast: 'ha_boolean' }),
            );

            await expect(
                evaluate(root, { entity: entity(true) }, ['on']),
            ).resolves.toBe(true);
        });

        it.each<['number' | 'string' | 'boolean', Operator, boolean]>([
            ['number', 'is_null', true],
            ['string', 'is_null', true],
            ['number', 'is_not_null', false],
            ['boolean', 'is_not_null', false],
        ])(
            'ignores the %s cast before %s',
            async (cast, operator, expected) => {
                await expect(
                    evaluate(and(leaf(operator, [], { cast })), {
                        entity: entity(null),
                    }),
                ).resolves.toBe(expected);
            },
        );

        it('never casts the resolved value', async () => {
            await expect(
                evaluate(and(leaf('is', [['5', 'str']], { cast: 'number' })), {
                    entity: entity('5'),
                }),
            ).resolves.toBe(false);
        });
    });

    describe('entity', () => {
        const other = (extra: Record<string, unknown> = {}): Condition =>
            ({
                condition: 'entity',
                entity: 'person.jane',
                property: 'state',
                operator: 'is',
                values: [{ value: 'home', valueType: 'str' }],
                ...extra,
            }) as Condition;

        it("tests another entity's current state", async () => {
            states['person.jane'] = entity('home');

            await expect(evaluate(and(other()))).resolves.toBe(true);
        });
    });

    describe('context', () => {
        const context = (propertyType: 'flow' | 'global'): Condition => ({
            condition: 'context',
            property: 'mode',
            propertyType,
            operator: 'is',
            values: [{ value: 'night', valueType: 'str' }],
        });

        it.each([
            ['flow', flow],
            ['global', global],
        ] as const)(
            'reads %s context at evaluation time',
            async (type, store) => {
                const root = and(context(type));
                store.set('mode', 'day');
                await expect(evaluate(root)).resolves.toBe(false);

                store.set('mode', 'night');
                await expect(evaluate(root)).resolves.toBe(true);
            },
        );
    });

    describe('the input message', () => {
        it('is read by a JSONata condition and a JSONata value', async () => {
            const message = { payload: 'on' };

            await expect(
                evaluate(
                    and(
                        { condition: 'jsonata', expression: 'payload = "on"' },
                        leaf('is', [['payload', 'jsonata']]),
                    ),
                    { message },
                ),
            ).resolves.toBe(true);
        });

        it('compares an unset msg value as unset flow context does', async () => {
            const root = and(leaf('is_not', [['a.b', 'msg']]));

            await expect(evaluate(root, { message: {} })).resolves.toBe(true);
        });

        it('reads a msg value from it', async () => {
            await expect(
                evaluate(and(leaf('is', [['payload', 'msg']])), {
                    message: { payload: 'on' },
                }),
            ).resolves.toBe(true);
        });
    });

    describe('a looked up msg list or text', () => {
        it.each<[Operator, unknown, string, boolean]>([
            ['in', ['a', 'b'], 'b', true],
            ['not_in', ['a', 'b'], 'b', false],
            ['in', 'unlocked', 'lock', true],
            ['not_in', 'unlocked', 'lock', false],
            ['not_in', 'unlocked', 'open', true],
        ])(
            'matches %s %j with state %s',
            async (operator, payload, state, result) => {
                await expect(
                    evaluate(and(leaf(operator, [['payload', 'msg']])), {
                        entity: entity(state),
                        message: { payload },
                    }),
                ).resolves.toBe(result);
            },
        );
    });

    describe('a msg property as the subject', () => {
        const context = (
            property: string,
            operator: Operator = 'is',
        ): Condition => ({
            condition: 'context',
            property,
            propertyType: 'msg',
            operator,
            values: [{ value: 'night', valueType: 'str' }],
        });

        it('is tested by a context condition', async () => {
            await expect(
                evaluate(and(context('payload.mode')), {
                    message: { payload: { mode: 'night' } },
                }),
            ).resolves.toBe(true);
        });

        it.each<[string, NodeMessage | undefined]>([
            ["the property isn't set", { payload: {} }],
            ["a parent of it isn't set", {}],
            ['the node has no message', undefined],
        ])('fails when %s', async (_, message) => {
            await expect(
                evaluate(and(context('payload.mode', 'is_not')), { message }),
            ).resolves.toBe(false);
        });
    });

    describe('missing subject', () => {
        const operators: Operator[] = [
            'is',
            'is_not',
            'not_in',
            'is_false',
            'regex',
            'does_not_contain',
            'is_null',
            'is_not_null',
        ];
        const values = ['on'];

        it.each(operators)(
            'fails %s when the property is undefined',
            async (operator) => {
                await expect(
                    evaluate(
                        and(
                            leaf(operator, values, {
                                property: 'attributes.nope',
                                cast: 'string',
                            }),
                        ),
                    ),
                ).resolves.toBe(false);
            },
        );

        it.each(operators)(
            'fails %s when there is no old state',
            async (operator) => {
                await expect(
                    evaluate(and(leaf(operator, values, { state: 'old' })), {
                        prevEntity: null,
                    }),
                ).resolves.toBe(false);
            },
        );

        it('passes when wrapped in not', async () => {
            await expect(
                evaluate(
                    and({
                        condition: 'not',
                        conditions: [
                            leaf('is', ['on'], { property: 'attributes.nope' }),
                        ],
                    }),
                ),
            ).resolves.toBe(true);
        });

        it('treats unknown and unavailable as ordinary strings', async () => {
            await expect(
                evaluate(and(leaf('is', ['unavailable'])), {
                    entity: entity('unavailable'),
                }),
            ).resolves.toBe(true);
        });

        it('fails a missing entity and warns once per node', async () => {
            const root = and({
                condition: 'entity',
                entity: 'person.gone',
                property: 'state',
                operator: 'is_not',
                values: [{ value: 'home', valueType: 'str' }],
            });

            await expect(evaluate(root)).resolves.toBe(false);
            await expect(evaluate(root)).resolves.toBe(false);

            expect(node.warn).toHaveBeenCalledOnce();
        });
    });

    describe('jsonata', () => {
        const expression = (value: string): Condition => ({
            condition: 'jsonata',
            expression: value,
        });

        it('sees the new and old state of the triggering entity', async () => {
            await expect(
                evaluate(
                    and(
                        expression(
                            '$entity().state = "on" and $prevEntity().state = "off"',
                        ),
                    ),
                ),
            ).resolves.toBe(true);
        });

        it('has no message', async () => {
            await expect(
                evaluate(and(expression('$exists(payload)'))),
            ).resolves.toBe(false);
        });

        it.each(['1', '"true"', '$entity().state'])(
            'passes only on true, not on %s',
            async (value) => {
                await expect(evaluate(and(expression(value)))).resolves.toBe(
                    false,
                );
            },
        );

        it('is absent when the expression is empty', async () => {
            await expect(
                evaluate({
                    condition: 'or',
                    conditions: [expression(''), leaf('is', ['off'])],
                }),
            ).resolves.toBe(false);
            await expect(
                evaluate({ condition: 'or', conditions: [expression('')] }),
            ).resolves.toBe(true);
        });
    });

    describe('errors', () => {
        const passes = leaf('is', ['on']);

        it.each([
            ['bad JSONata', { condition: 'jsonata', expression: '(' }],
            ['failing JSONata', { condition: 'jsonata', expression: '$x()' }],
            ['an invalid regex', leaf('regex', ['('])],
            ['bad JSONata as a value', leaf('is', [['(', 'jsonata']])],
        ] as [string, Condition][])('throws on %s', async (_, broken) => {
            // the passing sibling must not hide the error
            await expect(
                evaluate({ condition: 'or', conditions: [passes, broken] }),
            ).rejects.toThrow();
        });

        it('throws on a context store error', async () => {
            node.context.mockImplementation(() => {
                throw new Error('store unavailable');
            });

            await expect(
                evaluate(and(leaf('is', [['mode', 'flow']]))),
            ).rejects.toThrow('store unavailable');
        });
    });
});
