import { cloneDeep } from 'lodash';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { evaluateConditions } from '../../../../src/common/conditions/evaluateConditions';
import { ConditionGroup } from '../../../../src/common/conditions/types';
import { PropertySelectorType } from '../../../../src/common/const';
import upgradeNotices from '../../../../src/common/services/UpgradeNotices';
import { ComparatorType, TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import { comparisonToCondition } from '../../../../src/helpers/migrate';
import { Rule } from '../../../../src/nodes/get-entities/types';
import { NodeMessage } from '../../../../src/types/nodes';
import { entity } from '../../../helpers/controllerTestUtils';
import {
    createGetEntities,
    ids,
    sendInput,
} from '../../../helpers/getEntitiesHarness';
import { setupOutputPropertiesRed } from '../../../helpers/outputPropertiesHarness';

const T = TypedInputTypes;
const C = ComparatorType;
const P = PropertySelectorType;

const rule = (
    condition: PropertySelectorType | undefined,
    property: string,
    logic: ComparatorType,
    value = '',
    valueType: TypedInputTypes = T.String,
): Rule => ({ condition, property, logic, value, valueType });

// The entity IDs a rule set finds, as an array output
async function find(...rules: Rule[]) {
    return findWith({ topic: 'on' }, ...rules);
}

async function findWith(message: NodeMessage, ...rules: Rule[]) {
    const { node } = createGetEntities({
        rules,
        outputEmptyResults: true,
    });
    const { send, done } = await sendInput(node, message);
    expect(done).toHaveBeenCalledExactlyOnceWith();
    return ids(send.mock.calls[0][0].payload);
}

// The entity IDs that pass the condition a state rule becomes
async function conditionFinds(
    message: NodeMessage,
    { property, logic, value, valueType }: Rule,
) {
    const { deps, node, websocket } = createGetEntities();
    const found = [];
    for (const state of Object.values(websocket.getStates())) {
        const passed = await evaluateConditions(
            {
                condition: 'and',
                conditions: [
                    comparisonToCondition({
                        property,
                        operator: logic,
                        value,
                        valueType,
                    }),
                ],
            },
            {
                node: node as any,
                entity: state,
                message,
                getState: (id) => websocket.getState(id),
                haBooleans: ['on', 'yes'],
                jsonataService: deps.jsonataService,
                typedInputService: deps.typedInputService,
            },
        );
        if (passed) found.push(state.entity_id);
    }
    return found;
}

describe('GetEntitiesController', function () {
    beforeAll(function () {
        setupOutputPropertiesRed();
        vi.mocked(RED._).mockImplementation((key: string) => key);
        const util = RED.util as any;
        util.generateId = () => 'parts_id';
        util.cloneMessage = cloneDeep;
    });

    describe('state rules', function () {
        it('finds every entity with no rules', async function () {
            expect(await find()).toEqual([
                'light.bedroom',
                'light.kitchen',
                'sensor.fridge',
                'switch.loose',
                'sun.sun',
            ]);
        });

        it('matches the state', async function () {
            expect(await find(rule(P.State, 'state', C.Is, 'on'))).toEqual([
                'light.bedroom',
                'switch.loose',
            ]);
        });

        it('treats a rule with no condition as a state rule', async function () {
            expect(
                await find(
                    rule(undefined, 'entity_id', C.StartsWith, 'light.'),
                ),
            ).toEqual(['light.bedroom', 'light.kitchen']);
        });

        it('matches an attribute and skips entities without it', async function () {
            expect(
                await find(
                    rule(P.State, 'attributes.unit_of_measurement', C.Is, '°C'),
                ),
            ).toEqual(['sensor.fridge']);
            expect(
                await find(
                    rule(
                        P.State,
                        'attributes.unit_of_measurement',
                        C.IsNot,
                        '°C',
                    ),
                ),
            ).toEqual([]);
        });

        it('compares numbers', async function () {
            expect(
                await find(rule(P.State, 'state', C.IsLessThan, '5', T.Number)),
            ).toEqual(['sensor.fridge']);
        });

        it('reads the value from the message or JSONata', async function () {
            expect(
                await find(rule(P.State, 'state', C.Is, 'topic', T.Message)),
            ).toEqual(['light.bedroom', 'switch.loose']);
            expect(
                await find(
                    rule(P.State, 'state', C.Is, '$string(4)', T.JSONata),
                ),
            ).toEqual(['sensor.fridge']);
        });

        it('needs every rule to match', async function () {
            expect(
                await find(
                    rule(P.State, 'state', C.Is, 'on'),
                    rule(P.State, 'entity_id', C.StartsWith, 'light.'),
                ),
            ).toEqual(['light.bedroom']);
        });
    });

    describe('state rules compare like conditions', function () {
        const message = {
            topic: 'on',
            list: 'on,off',
            items: ['on', 'off'],
            count: 4,
        };

        it.each([
            rule(P.State, 'state', C.Is, 'on'),
            rule(P.State, 'state', C.IsNot, 'on'),
            rule(P.State, 'state', C.Is, '4', T.Number),
            rule(P.State, 'state', C.IsNot, '4', T.Number),
            rule(P.State, 'state', C.Is, 'true', T.Boolean),
            rule(P.State, 'state', C.Is, '^o', T.Regex),
            rule(P.State, 'state', C.IsNot, '^o', T.Regex),
            rule(P.State, 'state', C.IsLessThan, '4', T.Number),
            rule(P.State, 'state', C.IsLessThanOrEqual, '4', T.Number),
            rule(P.State, 'state', C.IsGreaterThan, '3', T.Number),
            rule(
                P.State,
                'attributes.brightness',
                C.IsGreaterThanOrEqual,
                '200',
                T.Number,
            ),
            rule(P.State, 'state', C.Includes, 'on, off'),
            rule(P.State, 'state', C.DoesNotInclude, 'on, off'),
            rule(P.State, 'state', C.Includes, 'list', T.Message),
            rule(P.State, 'state', C.Includes, 'items', T.Message),
            rule(P.State, 'state', C.DoesNotInclude, 'missing', T.Message),
            rule(P.State, 'entity_id', C.StartsWith, 'light.'),
            rule(P.State, 'attributes.brightness', C.StartsWith, '2'),
            rule(P.State, 'state', C.Is, 'topic', T.Message),
            rule(P.State, 'state', C.Is, 'count', T.Message),
            rule(P.State, 'state', C.Is, '$string(4)', T.JSONata),
            rule(P.State, 'state', C.Is, 'state', T.Entity),
            rule(P.State, 'attributes.unit_of_measurement', C.IsNot, '°C'),
            rule(P.State, 'state', C.Is, '', T.Regex),
        ])(
            'finds what the condition finds: $property $logic $value ($valueType)',
            async function (stateRule) {
                expect(await findWith(message, stateRule)).toEqual(
                    await conditionFinds(message, stateRule),
                );
            },
        );

        it('compares a date as text, as 0.x did', async function () {
            const after = (value: string, valueType = T.String) =>
                rule(
                    P.State,
                    'last_changed',
                    C.IsGreaterThan,
                    value,
                    valueType,
                );
            const all = await find();

            expect(await find(after('2000-01-01'))).toEqual(all);
            expect(await find(after('9999-01-01'))).toEqual([]);
            expect(
                await findWith(
                    { payload: '2000-01-01' },
                    after('payload', T.Message),
                ),
            ).toEqual(all);
        });

        it.each([
            ['a number', { payload: 5 }],
            ['nothing', {}],
        ])(
            'finds nothing comparing a date with %s from the message',
            async function (_, message) {
                expect(
                    await findWith(
                        message,
                        rule(
                            P.State,
                            'last_changed',
                            C.IsLessThan,
                            'payload',
                            T.Message,
                        ),
                    ),
                ).toEqual([]);
            },
        );

        it('compares a msg number as a number', async function () {
            expect(
                await findWith(
                    message,
                    rule(P.State, 'state', C.Is, 'count', T.Message),
                ),
            ).toEqual(['sensor.fridge']);
        });

        it('starts with compares a number attribute as text', async function () {
            expect(
                await find(
                    rule(P.State, 'attributes.brightness', C.StartsWith, '2'),
                ),
            ).toEqual(['light.bedroom']);
        });

        it('in and not in with an unset value fail and pass', async function () {
            expect(
                await find(
                    rule(P.State, 'state', C.Includes, 'missing', T.Message),
                ),
            ).toEqual([]);
            expect(
                await find(
                    rule(
                        P.State,
                        'state',
                        C.DoesNotInclude,
                        'missing',
                        T.Message,
                    ),
                ),
            ).toHaveLength(5);
        });

        it('an empty regex matches nothing', async function () {
            expect(
                await find(rule(P.State, 'state', C.Is, '', T.Regex)),
            ).toEqual([]);
        });

        it('compares rules from msg.payload.rules the same way', async function () {
            expect(
                await findWith({
                    count: 4,
                    payload: {
                        rules: [
                            rule(P.State, 'state', C.Is, 'count', T.Message),
                        ],
                    },
                }),
            ).toEqual(['sensor.fridge']);
        });

        it('only compares order for numbers in msg.payload.rules', async function () {
            const rules = [
                rule(P.State, 'last_changed', C.IsGreaterThan, '2000-01-01'),
            ];

            expect(await findWith({ payload: { rules } })).toEqual([]);
        });
    });

    // Saved, it only reported an error. Rules as conditions must not turn it
    // into one that finds everything
    it('a saved rule with no property finds nothing, negated regex too', async function () {
        expect(
            await find(rule(P.State, '', C.IsNot, '^O', 're' as never)),
        ).toEqual([]);
    });

    describe('state rules on the old comparisons', function () {
        // A group of the bedroom light and the fridge, added for these
        // tests, which the bedroom light also names in an attribute
        async function findWithGroup(
            message: NodeMessage,
            ...rules: Rule[]
        ): Promise<string[]> {
            const { node, websocket } = createGetEntities({
                rules,
                outputEmptyResults: true,
            });
            websocket.states = {
                ...websocket.states,
                'light.bedroom': entity('light.bedroom', 'on', {
                    brightness: 200,
                    group: 'group.lights',
                }),
                'group.lights': entity('group.lights', 'on', {
                    entity_id: ['light.bedroom', 'sensor.fridge'],
                }),
            } as never;
            const { send, done } = await sendInput(node, message);
            expect(done).toHaveBeenCalledExactlyOnceWith();
            return ids(send.mock.calls[0][0].payload);
        }

        it('in group finds the members of the group', async function () {
            expect(
                await findWithGroup(
                    {},
                    rule(P.State, 'entity_id', C.InGroup, 'group.lights'),
                ),
            ).toEqual(['light.bedroom', 'sensor.fridge']);
        });

        it('in group reads the group from the message', async function () {
            expect(
                await findWithGroup(
                    { group: 'group.lights' },
                    rule(P.State, 'entity_id', C.InGroup, 'group', T.Message),
                ),
            ).toEqual(['light.bedroom', 'sensor.fridge']);
        });

        it("in group reads the group from the entity's own property", async function () {
            expect(
                await findWithGroup(
                    {},
                    rule(
                        P.State,
                        'entity_id',
                        C.InGroup,
                        'attributes.group',
                        T.Entity,
                    ),
                ),
            ).toEqual(['light.bedroom']);
        });

        it('in group finds nothing for an unknown group or a missing property', async function () {
            expect(
                await findWithGroup(
                    {},
                    rule(P.State, 'entity_id', C.InGroup, 'group.nope'),
                ),
            ).toEqual([]);
            expect(
                await findWithGroup(
                    {},
                    rule(P.State, 'attributes.nope', C.InGroup, 'group.lights'),
                ),
            ).toEqual([]);
        });

        it('JSONata passes an entity only for a true result', async function () {
            expect(
                await find(
                    rule(
                        P.State,
                        '',
                        C.JSONata,
                        '$entity().state = topic',
                        T.JSONata,
                    ),
                ),
            ).toEqual(['light.bedroom', 'switch.loose']);
            expect(
                await find(
                    rule(P.State, '', C.JSONata, '$entity().state', T.JSONata),
                ),
            ).toEqual([]);
        });

        it('a blank JSONata expression passes every entity', async function () {
            expect(
                await find(rule(P.State, '', C.JSONata, '', T.JSONata)),
            ).toHaveLength(5);
        });

        it('an operator conditions lack passes a property that is set and not empty', async function () {
            expect(
                await findWith({
                    payload: {
                        rules: [
                            rule(P.State, 'attributes.brightness', C.IsNull),
                        ],
                    },
                }),
            ).toEqual(['light.bedroom']);
        });
    });

    describe('device rules', function () {
        it('matches a device property', async function () {
            expect(
                await find(rule(P.Device, 'manufacturer', C.Is, 'Ikea')),
            ).toEqual(['light.bedroom', 'light.kitchen']);
            expect(
                await find(
                    rule(P.Device, 'name_by_user', C.Is, 'Fridge sensor'),
                ),
            ).toEqual(['sensor.fridge']);
        });

        it('skips entities without a device', async function () {
            expect(
                await find(rule(P.Device, 'manufacturer', C.IsNot, 'Ikea')),
            ).toEqual(['sensor.fridge']);
        });

        it.each([P.Device, P.Label])(
            'reports a comparator a %s rule has no use for',
            async function (kind) {
                const { node } = createGetEntities({
                    rules: [rule(kind, 'name', C.InGroup, 'x')],
                });

                const { done } = await sendInput(node);

                expect(done).toHaveBeenCalledExactlyOnceWith(
                    new Error('Unknown comparator type: in_group'),
                );
            },
        );
    });

    describe('area rules', function () {
        it("uses the entity's own area, then its device's", async function () {
            expect(await find(rule(P.Area, 'name', C.Is, 'Kitchen'))).toEqual([
                'light.kitchen',
                'sensor.fridge',
            ]);
            expect(await find(rule(P.Area, 'name', C.Is, 'Bedroom'))).toEqual([
                'light.bedroom',
            ]);
        });

        it('matches an alias', async function () {
            expect(
                await find(rule(P.Area, 'aliases', C.Contains, 'cooking')),
            ).toEqual(['light.kitchen', 'sensor.fridge']);
        });

        it('matches a list of areas', async function () {
            expect(
                await find(
                    rule(P.Area, 'area_id', C.Includes, 'kitchen, bedroom'),
                ),
            ).toEqual(['light.bedroom', 'light.kitchen', 'sensor.fridge']);
        });
    });

    describe('floor rules', function () {
        it("uses the floor of the entity's area", async function () {
            expect(await find(rule(P.Floor, 'name', C.Is, 'Upstairs'))).toEqual(
                ['light.bedroom'],
            );
            expect(
                await find(rule(P.Floor, 'floor_id', C.Is, 'ground')),
            ).toEqual(['light.kitchen', 'sensor.fridge']);
        });

        it('matches a level above 0 from JSONata', async function () {
            expect(
                await find(rule(P.Floor, 'level', C.Is, '1', T.JSONata)),
            ).toEqual(['light.bedroom']);
        });
    });

    describe('child devices', function () {
        async function findWithChildren(...rules: Rule[]): Promise<string[]> {
            const { node, websocket } = createGetEntities({
                rules,
                outputEmptyResults: true,
            });
            websocket.devices = [
                ...websocket.devices,
                {
                    id: 'fridge_child',
                    name: 'Fridge drawer',
                    parent_device_id: 'fridge',
                    labels: [],
                },
                {
                    id: 'fridge_grandchild',
                    name: 'Fridge probe',
                    parent_device_id: 'fridge_child',
                    labels: [],
                },
                {
                    id: 'fridge_child_upstairs',
                    name: 'Fridge remote',
                    area_id: 'bedroom',
                    parent_device_id: 'fridge',
                    labels: [],
                },
                {
                    id: 'cycle_a',
                    name: 'Cycle A',
                    parent_device_id: 'cycle_b',
                    labels: [],
                },
                {
                    id: 'cycle_b',
                    name: 'Cycle B',
                    parent_device_id: 'cycle_a',
                    labels: [],
                },
            ] as never;
            websocket.entities = new Map([
                ...websocket.entities,
                [
                    'sensor.drawer',
                    {
                        entity_id: 'sensor.drawer',
                        device_id: 'fridge_child',
                        labels: [],
                    },
                ],
                [
                    'sensor.probe',
                    {
                        entity_id: 'sensor.probe',
                        device_id: 'fridge_grandchild',
                        labels: [],
                    },
                ],
                [
                    'sensor.drawer_override',
                    {
                        entity_id: 'sensor.drawer_override',
                        device_id: 'fridge_child',
                        area_id: 'bedroom',
                        labels: [],
                    },
                ],
                [
                    'sensor.fridge_remote',
                    {
                        entity_id: 'sensor.fridge_remote',
                        device_id: 'fridge_child_upstairs',
                        labels: [],
                    },
                ],
                [
                    'sensor.cycle',
                    {
                        entity_id: 'sensor.cycle',
                        device_id: 'cycle_a',
                        labels: [],
                    },
                ],
            ]) as never;
            websocket.states = {
                ...websocket.states,
                'sensor.drawer': entity('sensor.drawer', 'on'),
                'sensor.probe': entity('sensor.probe', 'on'),
                'sensor.drawer_override': entity(
                    'sensor.drawer_override',
                    'on',
                ),
                'sensor.fridge_remote': entity('sensor.fridge_remote', 'on'),
                'sensor.cycle': entity('sensor.cycle', 'on'),
            } as never;
            const { send, done } = await sendInput(node, {});
            expect(done).toHaveBeenCalledExactlyOnceWith();
            return ids(send.mock.calls[0][0].payload);
        }

        it('inherits area, floor, and area labels from the parent device', async function () {
            expect(
                await findWithChildren(rule(P.Area, 'name', C.Is, 'Kitchen')),
            ).toEqual([
                'light.kitchen',
                'sensor.fridge',
                'sensor.drawer',
                'sensor.probe',
            ]);
            expect(
                await findWithChildren(rule(P.Floor, 'name', C.Is, 'Ground')),
            ).toEqual([
                'light.kitchen',
                'sensor.fridge',
                'sensor.drawer',
                'sensor.probe',
            ]);
            expect(
                await findWithChildren(rule(P.Label, 'name', C.Is, 'Food')),
            ).toEqual([
                'light.kitchen',
                'sensor.fridge',
                'sensor.drawer',
                'sensor.probe',
            ]);
        });

        it("keeps an entity's or child device's own area instead of the parent's", async function () {
            expect(
                await findWithChildren(rule(P.Area, 'name', C.Is, 'Bedroom')),
            ).toEqual([
                'light.bedroom',
                'sensor.drawer_override',
                'sensor.fridge_remote',
            ]);
            expect(
                await findWithChildren(rule(P.Floor, 'name', C.Is, 'Upstairs')),
            ).toEqual([
                'light.bedroom',
                'sensor.drawer_override',
                'sensor.fridge_remote',
            ]);
        });
    });

    describe('null and number registry values', function () {
        it('"is null" matches a device that was never renamed', async function () {
            expect(
                await find(rule(P.Device, 'name_by_user', C.IsNull)),
            ).toEqual(['light.bedroom', 'light.kitchen']);
        });
        it('"!=" matches a device with a null property', async function () {
            expect(
                await find(
                    rule(P.Device, 'name_by_user', C.IsNot, 'Fridge sensor'),
                ),
            ).toEqual(['light.bedroom', 'light.kitchen']);
        });
        it('floor level 0 matches the ground floor', async function () {
            expect(
                await find(rule(P.Floor, 'level', C.Is, '0', T.JSONata)),
            ).toEqual(['light.kitchen', 'sensor.fridge']);
        });
        it('floor level matches a string value, the only literal the editor offers', async function () {
            expect(await find(rule(P.Floor, 'level', C.Is, '1'))).toEqual([
                'light.bedroom',
            ]);
        });
    });

    describe('label rules', function () {
        it("matches the entity's, its device's or its area's labels", async function () {
            expect(await find(rule(P.Label, 'name', C.Is, 'Night'))).toEqual([
                'light.bedroom',
            ]);
            expect(
                await find(rule(P.Label, 'label_id', C.Is, 'lighting')),
            ).toEqual(['light.bedroom', 'light.kitchen']);
            expect(await find(rule(P.Label, 'name', C.Is, 'Food'))).toEqual([
                'light.kitchen',
                'sensor.fridge',
            ]);
        });

        it('"not in" leaves out entities with any of the labels', async function () {
            expect(
                await find(
                    rule(P.Label, 'label_id', C.DoesNotInclude, 'night, food'),
                ),
            ).toEqual(['switch.loose']);
        });

        it('skips entities without a registry entry', async function () {
            expect(
                await find(rule(P.Label, 'name', C.IsNot, 'Night')),
            ).not.toContain('sun.sun');
        });
    });

    describe('a looked up list of registry values', function () {
        const list = (logic: ComparatorType, property: string, type = P.Area) =>
            rule(type, property, logic, 'payload', T.Message);

        it('in takes each item as one whole value', async function () {
            const message = { payload: ['Kitchen', 'Bedroom, Office'] };

            expect(await findWith(message, list(C.Includes, 'name'))).toEqual([
                'light.kitchen',
                'sensor.fridge',
            ]);
        });

        it('not in leaves out each item', async function () {
            expect(
                await findWith(
                    { payload: ['night', 'food'] },
                    list(C.DoesNotInclude, 'label_id', P.Label),
                ),
            ).toEqual(['switch.loose']);
        });

        it('in takes numbers as their text', async function () {
            expect(
                await findWith(
                    { payload: [1] },
                    list(C.Includes, 'level', P.Floor),
                ),
            ).toEqual(['light.bedroom']);
        });
    });

    // The fixtures have a floor at level 0 and one at level 1
    describe('floor level order', function () {
        const level = (logic: ComparatorType, value: string, type = T.String) =>
            rule(P.Floor, 'level', logic, value, type);
        const ground = ['light.kitchen', 'sensor.fridge'];
        const upstairs = ['light.bedroom'];
        const both = ['light.bedroom', ...ground];

        it.each([
            [C.IsGreaterThan, '0', upstairs],
            [C.IsGreaterThanOrEqual, '0', both],
            [C.IsLessThan, '1', ground],
            [C.IsLessThanOrEqual, '1', both],
        ])('level %s %s', async function (logic, value, expected) {
            expect(await find(level(logic, value))).toEqual(expected);
        });

        it('compares a number from the message', async function () {
            expect(
                await findWith(
                    { payload: 0 },
                    level(C.IsGreaterThan, 'payload', T.Message),
                ),
            ).toEqual(upstairs);
        });

        it.each(['', ' ', 'up'])(
            'finds nothing against %j, which is no number',
            async function (value) {
                expect(
                    await find(level(C.IsGreaterThanOrEqual, value)),
                ).toEqual([]);
            },
        );
    });

    // Every seeded state was last changed just now
    describe('timeSinceChangedMs rules', function () {
        const elapsed = (
            logic: ComparatorType,
            value: string,
            valueType = T.Number,
        ) => rule(P.State, 'timeSinceChangedMs', logic, value, valueType);

        it.each([
            [C.IsLessThan, '60000', T.Number],
            [C.IsLessThanOrEqual, '60000', T.String],
            [C.IsNot, '-1', T.Number],
        ])('%s %s passes', async function (logic, value, valueType) {
            expect(await find(elapsed(logic, value, valueType))).toEqual(
                await find(),
            );
        });

        it.each([
            [C.IsGreaterThan, '60000'],
            [C.IsGreaterThanOrEqual, '60000'],
            [C.Is, '-1'],
        ])('%s %s fails', async function (logic, value) {
            expect(await find(elapsed(logic, value))).toEqual([]);
        });

        it.each([60000, '60000'])(
            'reads %j from the message',
            async function (payload) {
                expect(
                    await findWith(
                        { payload },
                        elapsed(C.IsLessThan, 'payload', T.Message),
                    ),
                ).toEqual(await find());
            },
        );

        it.each([{}, { payload: 'soon' }, { payload: '5' }])(
            'is not passes with %j as the message, as 0.x did',
            async function (message) {
                expect(
                    await findWith(
                        message,
                        elapsed(C.IsNot, 'payload', T.Message),
                    ),
                ).toEqual(await find());
            },
        );

        it('is not a text passes', async function () {
            expect(await find(elapsed(C.IsNot, '5', T.String))).toEqual(
                await find(),
            );
        });

        it('is never equals a text from the message', async function () {
            expect(
                await findWith(
                    { payload: '0' },
                    elapsed(C.Is, 'payload', T.Message),
                ),
            ).toEqual([]);
        });

        it.each([{}, { payload: 'soon' }])(
            'finds nothing with %j as the message',
            async function (message) {
                expect(
                    await findWith(
                        message,
                        elapsed(C.IsLessThan, 'payload', T.Message),
                    ),
                ).toEqual([]);
            },
        );
    });

    describe('saved conditions', function () {
        const kitchenOrBedroom: ConditionGroup = {
            condition: 'or',
            conditions: ['Kitchen', 'Bedroom'].map((value) => ({
                condition: 'area',
                property: 'name',
                operator: 'is',
                values: [{ value, valueType: 'str' }],
            })),
        };

        it('finds what passes the condition tree', async function () {
            const { node } = createGetEntities({
                conditions: kitchenOrBedroom,
            });

            const { send } = await sendInput(node);

            expect(ids(send.mock.calls[0][0].payload)).toEqual([
                'light.bedroom',
                'light.kitchen',
                'sensor.fridge',
            ]);
        });

        it.each([
            ['conditions', { conditions: [] }],
            ['rules', { rules: [] }],
        ])('give way to msg.payload.%s', async function (_, payload) {
            vi.spyOn(upgradeNotices, 'recordInput').mockResolvedValue();
            const { node } = createGetEntities({
                conditions: kitchenOrBedroom,
            });

            const { send } = await sendInput(node, { payload });

            expect(send.mock.calls[0][0].payload).toHaveLength(5);
        });
    });

    describe('rules from the message', function () {
        it.each([C.Is, C.IsNot])(
            'finds nothing with %s on a rule that names no property',
            async function (logic) {
                const { node } = createGetEntities({
                    outputEmptyResults: true,
                });

                const { send, done } = await sendInput(node, {
                    payload: { rules: [{ logic, value: 'on' }] },
                });

                expect(done).toHaveBeenCalledExactlyOnceWith();
                expect(send.mock.calls[0][0].payload).toEqual([]);
            },
        );

        it('msg.payload.rules replaces the configured rules', async function () {
            const { node } = createGetEntities({
                rules: [rule(P.State, 'state', C.Is, 'on')],
            });

            const { send } = await sendInput(node, {
                payload: {
                    rules: [rule(P.Area, 'name', C.Is, 'Bedroom')],
                },
            });

            expect(send.mock.calls[0][0].payload).toEqual([
                expect.objectContaining({ entity_id: 'light.bedroom' }),
            ]);
        });

        it('warns once and lists the node until rules stop being sent', async function () {
            const recordInput = vi
                .spyOn(upgradeNotices, 'recordInput')
                .mockResolvedValue();
            const { node } = createGetEntities();
            const warn = vi.spyOn(node, 'warn');
            const message = () => ({
                payload: { rules: [rule(P.State, 'state', C.Is, 'on')] },
            });

            await sendInput(node, message());
            await sendInput(node, message());

            expect(warn).toHaveBeenCalledExactlyOnceWith(
                'ha-get-entities.warning.rules_deprecated',
            );
            expect(recordInput).toHaveBeenCalledWith(
                node,
                'input-get-entities-rules',
            );
            recordInput.mockRestore();
        });

        it.each([
            ['saved rules', {}],
            [
                'rules beside conditions',
                {
                    rules: [{ property: 'state', logic: 'is', value: 'on' }],
                    conditions: [],
                },
            ],
        ])('warns of and lists nothing for %s', async function (_, payload) {
            const recordInput = vi
                .spyOn(upgradeNotices, 'recordInput')
                .mockResolvedValue();
            const { node } = createGetEntities({
                rules: [rule(P.State, 'state', C.Is, 'on')],
            });
            const warn = vi.spyOn(node, 'warn');

            const { done } = await sendInput(node, { payload });

            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(warn).not.toHaveBeenCalled();
            expect(recordInput).not.toHaveBeenCalled();
            recordInput.mockRestore();
        });

        it('fails invalid rules without sending', async function () {
            const { node } = createGetEntities();

            const { send, done } = await sendInput(node, {
                payload: { rules: [{ condition: 'nope' }] },
            });

            expect(send).not.toHaveBeenCalled();
            expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        });
    });

    describe('output', function () {
        const onRule = [rule(P.State, 'state', C.Is, 'on')];
        const noneRule = [rule(P.State, 'state', C.Is, 'missing')];

        it('sends an array of states to the output location', async function () {
            const { node, status } = createGetEntities({
                rules: onRule,
                outputLocation: 'found.lights',
            });

            const { send, done } = await sendInput(node, { payload: 'kept' });

            const sent = send.mock.calls[0][0];
            expect(sent.payload).toBe('kept');
            expect(sent.found.lights).toEqual([
                expect.objectContaining({ entity_id: 'light.bedroom' }),
                expect.objectContaining({ entity_id: 'switch.loose' }),
            ]);
            expect(status.setSuccess).toHaveBeenCalledWith([
                'ha-get-entities.status.number_of_results',
                { count: 2 },
            ]);
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it('can write to flow context', async function () {
            const { node } = createGetEntities({
                rules: onRule,
                outputType: 'count',
                outputLocationType: T.Flow,
                outputLocation: 'lightsOn',
            });

            const { send } = await sendInput(node);

            expect(node.flowStore.get('lightsOn')).toBe(2);
            expect(send).toHaveBeenCalledExactlyOnceWith({});
        });

        it('sends a copy of the states', async function () {
            const { node, websocket } = createGetEntities({ rules: onRule });

            const { send } = await sendInput(node);
            send.mock.calls[0][0].payload[0].state = 'changed';

            expect(websocket.getState('light.bedroom')?.state).toBe('on');
        });

        it('sends an empty array with output empty results on', async function () {
            const { node } = createGetEntities({
                rules: noneRule,
                outputEmptyResults: true,
            });

            const { send, done } = await sendInput(node);

            expect(send).toHaveBeenCalledExactlyOnceWith({ payload: [] });
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it('sends nothing for no results with output empty results off', async function () {
            const { node, status } = createGetEntities({ rules: noneRule });

            const { send, done } = await sendInput(node);

            expect(send).not.toHaveBeenCalled();
            expect(status.setFailed).toHaveBeenCalledWith(
                'home-assistant.status.no_results',
            );
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it.each([
            { rules: onRule, count: 2 },
            { rules: noneRule, count: 0 },
        ])('count sends $count', async function ({ rules, count }) {
            const { node } = createGetEntities({
                rules,
                outputType: 'count',
            });

            const { send } = await sendInput(node);

            expect(send).toHaveBeenCalledExactlyOnceWith({ payload: count });
        });

        it('split sends a message for each entity', async function () {
            const { node, status } = createGetEntities({
                rules: onRule,
                outputType: 'split',
            });

            const { send, done } = await sendInput(node, {
                _msgid: 'original',
                topic: 't',
            });

            expect(send.mock.calls.map(([msg]) => msg)).toEqual([
                {
                    topic: 't',
                    payload: expect.objectContaining({
                        entity_id: 'light.bedroom',
                    }),
                    parts: { id: 'parts_id', count: 2, index: 0 },
                },
                {
                    topic: 't',
                    payload: expect.objectContaining({
                        entity_id: 'switch.loose',
                    }),
                    parts: { id: 'parts_id', count: 2, index: 1 },
                },
            ]);
            expect(status.setSuccess).toHaveBeenCalledWith([
                'ha-get-entities.status.number_of_results',
                { count: 2 },
            ]);
            expect(done).toHaveBeenCalledExactlyOnceWith();
        });

        it.each(['split', 'random'])(
            '%s with no results sends nothing',
            async function (outputType) {
                const { node, status } = createGetEntities({
                    rules: noneRule,
                    outputType,
                    outputEmptyResults: true,
                });

                const { send, done } = await sendInput(node);

                expect(send).not.toHaveBeenCalled();
                expect(status.setFailed).toHaveBeenCalledWith(
                    'home-assistant.status.no_results',
                );
                expect(done).toHaveBeenCalledExactlyOnceWith();
            },
        );

        it('random with a count of 1 sends one state, not an array', async function () {
            const { node } = createGetEntities({
                rules: onRule,
                outputType: 'random',
            });

            const { send } = await sendInput(node);

            expect(send.mock.calls[0][0].payload).toEqual(
                expect.objectContaining({
                    entity_id: expect.stringMatching(
                        /^(light\.bedroom|switch\.loose)$/,
                    ),
                }),
            );
        });

        it.each([
            { count: 2, expected: 2 },
            { count: 10, expected: 3 },
        ])(
            'random with a count of $count sends $expected different states',
            async function ({ count, expected }) {
                const { node, status } = createGetEntities({
                    rules: [rule(P.State, 'entity_id', C.StartsWith, 's')],
                    outputType: 'random',
                    outputResultsCount: count,
                });

                const { send } = await sendInput(node);

                const ids = send.mock.calls[0][0].payload.map(
                    (state: { entity_id: string }) => state.entity_id,
                );
                expect(new Set(ids).size).toBe(expected);
                expect(status.setSuccess).toHaveBeenCalledWith([
                    'ha-get-entities.status.number_of_random_results',
                    { count: expected },
                ]);
            },
        );

        it('msg.payload.outputType overrides the configured one', async function () {
            const { node } = createGetEntities({ rules: onRule });

            const { send } = await sendInput(node, {
                payload: { outputType: 'count' },
            });

            expect(send).toHaveBeenCalledExactlyOnceWith({ payload: 2 });
        });
    });

    describe('work shared between entities', function () {
        const jsonataRule = (expression: string) =>
            rule(P.State, '', C.JSONata, expression, T.JSONata);

        it('looks an unset msg parent up once for each message', async function () {
            // Like Node-RED's, which throws when a parent isn't set
            const get = vi
                .spyOn(RED.util as any, 'getMessageProperty')
                .mockImplementation(() => {
                    throw new TypeError('msg.nope is undefined');
                });
            const { node } = createGetEntities({
                rules: [
                    rule(P.State, 'state', C.IsNot, 'nope.deeper', T.Message),
                ],
            });

            const { send } = await sendInput(node);

            // Every entity compares with no value
            expect(ids(send.mock.calls[0][0].payload)).toHaveLength(5);
            expect(get).toHaveBeenCalledTimes(1);
            get.mockRestore();
        });

        it('compiles a JSONata expression once for each message', async function () {
            const prepare = vi.spyOn(
                RED.util as any,
                'prepareJSONataExpression',
            );
            const { node } = createGetEntities({
                rules: [
                    jsonataRule('$entity().state = "on"'),
                    rule(P.State, 'entity_id', C.IsNot, '"x"', T.JSONata),
                ],
            });

            await sendInput(node);
            await sendInput(node);

            expect(prepare).toHaveBeenCalledTimes(4);
            prepare.mockRestore();
        });

        it('gives overlapping messages their own bindings', async function () {
            const { node } = createGetEntities({
                rules: [jsonataRule('$entity().state = want')],
                outputEmptyResults: true,
            });

            const [on, off] = await Promise.all([
                sendInput(node, { want: 'on' } as NodeMessage),
                sendInput(node, { want: 'off' } as NodeMessage),
            ]);

            expect(ids(on.send.mock.calls[0][0].payload)).toEqual([
                'light.bedroom',
                'switch.loose',
            ]);
            expect(ids(off.send.mock.calls[0][0].payload)).toEqual([
                'light.kitchen',
            ]);
        });

        it.each([
            { name: 'state', condition: P.State, property: 'state' },
            { name: 'label', condition: P.Label, property: 'name' },
            { name: 'device', condition: P.Device, property: 'name' },
        ])(
            'reads a flow value of a $name rule once for each message',
            async function ({ condition, property }) {
                const { node } = createGetEntities({
                    rules: [rule(condition, property, C.Is, 'want', T.Flow)],
                    outputEmptyResults: true,
                });
                const get = vi.spyOn(node.flowStore, 'get');

                await sendInput(node);
                await sendInput(node);

                expect(get).toHaveBeenCalledTimes(2);
            },
        );

        it('does not read a value that no entity reaches', async function () {
            const { node } = createGetEntities({
                rules: [
                    rule(P.State, 'state', C.Is, 'no such state'),
                    rule(P.State, 'state', C.Is, 'want', T.Flow),
                    rule(P.Device, 'name', C.Is, '$error("boom")', T.JSONata),
                ],
                outputType: 'count',
            });
            const get = vi.spyOn(node.flowStore, 'get');

            const { send, done } = await sendInput(node);

            expect(done).toHaveBeenCalledExactlyOnceWith();
            expect(send).toHaveBeenCalledExactlyOnceWith({ payload: 0 });
            expect(get).not.toHaveBeenCalled();
        });

        it('reports an error of a value that an entity reaches', async function () {
            const { node } = createGetEntities({
                rules: [
                    rule(P.State, 'state', C.Is, '$error("boom")', T.JSONata),
                ],
            });

            const { send, done } = await sendInput(node);

            expect(send).not.toHaveBeenCalled();
            expect(done.mock.calls[0][0].message).toContain('boom');
        });

        it('finds entities by a registry entry that was updated', async function () {
            const { node, websocket } = createGetEntities({
                rules: [rule(P.Area, 'name', C.Is, 'Pantry')],
                outputEmptyResults: true,
            });
            const before = await sendInput(node);

            websocket.areas = websocket.areas.map((area) =>
                area.area_id === 'kitchen' ? { ...area, name: 'Pantry' } : area,
            );
            const after = await sendInput(node);

            expect(before.send.mock.calls[0][0].payload).toEqual([]);
            expect(ids(after.send.mock.calls[0][0].payload)).toEqual([
                'light.kitchen',
                'sensor.fridge',
            ]);
        });
    });
});

describe('get entities msg.payload.conditions', function () {
    const leaf = (
        property: string,
        operator: string,
        value: string,
        extra: Record<string, unknown> = {},
    ) => ({
        condition: 'trigger_entity',
        property,
        operator,
        values: [{ value, valueType: 'str' }],
        ...extra,
    });
    const group = (condition: string, ...conditions: unknown[]) => ({
        condition,
        conditions,
    });
    const isOn = leaf('state', 'is', 'on');
    const isOff = leaf('state', 'is', 'off');
    const broken = { condition: 'jsonata', expression: '$notAFunction()' };

    async function run(
        conditions: unknown,
        payload: Record<string, unknown> = {},
        config: Record<string, unknown> = {},
    ) {
        const context = createGetEntities({
            outputEmptyResults: true,
            ...config,
        });
        const message = { topic: 'on', payload: { ...payload, conditions } };
        const { send, done } = await sendInput(context.node, message);
        return { ...context, send, done };
    }

    async function found(
        conditions: unknown,
        payload?: Record<string, unknown>,
        config?: Record<string, unknown>,
    ) {
        const { send, done } = await run(conditions, payload, config);
        expect(done).toHaveBeenCalledExactlyOnceWith();
        return ids(send.mock.calls[0][0].payload);
    }

    const all = [
        'light.bedroom',
        'light.kitchen',
        'sensor.fridge',
        'switch.loose',
        'sun.sun',
    ];

    it('finds the entities that pass and, or and not groups', async function () {
        const isLight = leaf('entity_id', 'starts_with', 'light.');

        expect(await found(group('and', isLight, isOn))).toEqual([
            'light.bedroom',
        ]);
        expect(await found(group('or', isOff, isOn))).toEqual([
            'light.bedroom',
            'light.kitchen',
            'switch.loose',
        ]);
        expect(await found(group('not', isOff, isLight))).toEqual([
            'sensor.fridge',
            'switch.loose',
            'sun.sun',
        ]);
        expect(
            await found(group('and', group('or', isOff, isOn), isLight)),
        ).toEqual(['light.bedroom', 'light.kitchen']);
    });

    it('accepts a list, or a single condition', async function () {
        expect(await found(isOff)).toEqual(['light.kitchen']);
        expect(
            await found([isOn, leaf('entity_id', 'contains', 'loose')]),
        ).toEqual(['switch.loose']);
    });

    it('casts the value of the entity being tested', async function () {
        expect(
            await found(
                leaf('state', 'is', '4', { cast: 'string', state: 'new' }),
            ),
        ).toEqual(['sensor.fridge']);
        expect(
            await found({
                condition: 'trigger_entity',
                property: 'state',
                cast: 'ha_boolean',
                operator: 'is_true',
                values: [],
            }),
        ).toEqual(['light.bedroom', 'switch.loose']);
    });

    it.each([
        ['str', 'group.lights'],
        ['msg', 'payload.group'],
        ['entity', 'attributes.group'],
    ])('finds the members of a %s group', async function (valueType, value) {
        const context = createGetEntities({ outputEmptyResults: true });
        const states = context.websocket.getStates() as Record<string, any>;
        states['light.kitchen'].attributes.group = 'group.lights';
        states['group.lights'] = entity('group.lights', 'on', {
            entity_id: ['light.kitchen'],
        });
        const { send } = await sendInput(context.node, {
            payload: {
                group: 'group.lights',
                conditions: {
                    ...leaf('entity_id', 'in_group', value),
                    values: [{ value, valueType }],
                },
            },
        });

        expect(ids(send.mock.calls[0][0].payload)).toEqual(['light.kitchen']);
    });

    it('finds nothing in a group that does not exist', async function () {
        expect(
            await found(leaf('entity_id', 'in_group', 'group.none')),
        ).toEqual([]);
    });

    it('gives a JSONata condition $entity() and msg', async function () {
        expect(
            await found(
                { condition: 'jsonata', expression: '$entity().state = want' },
                {},
            ),
        ).toEqual([]);
        expect(
            await found({
                condition: 'jsonata',
                expression: '$entity().state = topic',
            }),
        ).toEqual(['light.bedroom', 'switch.loose']);
    });

    it('tests another entity', async function () {
        const other = {
            condition: 'entity',
            entity: 'sensor.fridge',
            property: 'state',
            operator: 'is',
            values: [{ value: '4', valueType: 'str' }],
        };

        expect(await found(group('and', other))).toEqual(all);
        expect(await found(group('not', other))).toEqual([]);
    });

    it.each([
        ['an empty root', group('and')],
        ['an empty list', []],
        ['only disabled conditions', group('and', { ...isOn, enabled: false })],
        [
            'a disabled group',
            group('and', { ...group('or', isOn), enabled: false }),
        ],
    ])('finds every entity with %s', async function (_, conditions) {
        expect(await found(conditions)).toEqual(all);
    });

    it('skips a disabled condition', async function () {
        expect(
            await found(group('and', isOff, { ...broken, enabled: false })),
        ).toEqual(['light.kitchen']);
    });

    const never = leaf('state', 'is', 'never');
    const always = leaf('entity_id', 'contains', '.');

    it.each([
        ['and', group('and', never, broken), []],
        ['or', group('or', always, broken), all],
        ['not', group('not', always, broken), []],
        ['nested', group('or', group('not', never), broken), all],
        [
            'asynchronous',
            group('or', { condition: 'jsonata', expression: 'true' }, broken),
            all,
        ],
    ])(
        'stops evaluating an %s group once its result is known',
        async function (_, conditions, expected) {
            expect(await found(conditions)).toEqual(expected);
        },
    );

    it('reports the error of a condition it has to evaluate', async function () {
        const { send, done } = await run(group('and', always, broken));

        expect(done).toHaveBeenCalledExactlyOnceWith(expect.any(Error));
        expect(send).not.toHaveBeenCalled();
    });

    it('wins over saved rules and msg.payload.rules', async function () {
        const saved = rule(P.State, 'state', C.Is, 'on');

        expect(await found(isOff, {}, { rules: [saved] })).toEqual([
            'light.kitchen',
        ]);
        expect(await found(isOff, { rules: [saved] })).toEqual([
            'light.kitchen',
        ]);
        expect(await found(isOff, { rules: 'ignored' })).toEqual([
            'light.kitchen',
        ]);
    });

    it.each([
        ['null', null],
        ['a string', 'sunny'],
        ['an unknown type', { condition: 'time' }],
        [
            'a context condition',
            leaf('topic', 'is', 'on', {
                condition: 'context',
                propertyType: 'msg',
            }),
        ],
        ['a previous state', leaf('state', 'is', 'on', { state: 'old' })],
        ['an unknown operator', leaf('state', 'sounds_like', 'on')],
        ['the operator only rules convert to', leaf('state', 'is_set', 'on')],
        [
            'in_group on another entity',
            {
                ...leaf('state', 'in_group', 'group.lights'),
                condition: 'entity',
                entity: 'sun.sun',
            },
        ],
    ])('rejects %s', async function (_, conditions) {
        const { send, done, status } = await run(conditions);

        expect(done).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                message: expect.stringContaining('invalid_conditions'),
            }),
        );
        expect(send).not.toHaveBeenCalled();
        expect(status.setFailed).toHaveBeenCalled();
    });

    describe('device, area, floor and label conditions', function () {
        const registry = (
            condition: string,
            property: string,
            operator: string,
            value?: string,
            valueType: string = T.String,
        ) => ({
            condition,
            property,
            operator,
            values: value === undefined ? [] : [{ value, valueType }],
        });
        const lamp = ['light.bedroom', 'light.kitchen'];
        // The area's own, else the device's
        const inKitchen = ['light.kitchen', 'sensor.fridge'];

        it.each([
            ['device', 'manufacturer', 'Ikea', lamp],
            ['area', 'name', 'Kitchen', inKitchen],
            ['floor', 'name', 'Ground', inKitchen],
            ['label', 'name', 'Night', ['light.bedroom']],
        ])(
            'finds entities by a %s property',
            async function (condition, property, value, expected) {
                expect(
                    await found(registry(condition, property, 'is', value)),
                ).toEqual(expected);
            },
        );

        it.each([
            ['is_not', 'Ikea', ['sensor.fridge']],
            ['in', 'Ikea, Hue', lamp],
            ['not_in', 'Ikea, Hue', ['sensor.fridge']],
            ['starts_with', 'Ik', lamp],
            // Never part of a text
            ['in', 'Ikea Hue', []],
            // Part of a text
            ['contains', 'ke', lamp],
            ['does_not_contain', 'ke', ['sensor.fridge']],
            // An empty value fails both
            ['contains', '', []],
            ['does_not_contain', '', []],
        ])(
            'compares a property with %s %s',
            async function (operator, value, expected) {
                expect(
                    await found(
                        registry('device', 'manufacturer', operator, value),
                    ),
                ).toEqual(expected);
            },
        );

        it.each([
            ['in', 'pantry, cooking', inKitchen],
            ['not_in', 'pantry, cooking', ['light.bedroom']],
            // A whole item, never part of one
            ['in', 'cook', []],
            // msg.payload.rules and messages can still ask a list
            ['contains', 'cooking', inKitchen],
            ['contains', 'cook', []],
            ['does_not_contain', 'cooking', ['light.bedroom']],
        ])('tests a list with %s %s', async function (op, value, expected) {
            expect(await found(registry('area', 'aliases', op, value))).toEqual(
                expected,
            );
        });

        it('passes does_not_contain for a null property', async function () {
            const nickname = (operator: string) =>
                registry('device', 'name_by_user', operator, 'sensor');

            expect(await found(nickname('contains'))).toEqual([
                'sensor.fridge',
            ]);
            expect(await found(nickname('does_not_contain'))).toEqual(lamp);
        });

        it('passes a negated label operator only when no label matches', async function () {
            const label = (operator: string, value: string) =>
                registry('label', 'name', operator, value);
            const night = await found(label('contains', 'Nigh'));
            const rest = await found(label('does_not_contain', 'Nigh'));

            expect(night).toEqual(['light.bedroom']);
            expect(rest).not.toContain('light.bedroom');
            expect(rest.length).toBeGreaterThan(0);
            expect(await found(label('does_not_contain', ''))).toEqual([]);
            const number = { value: '5', valueType: T.Number };
            expect(
                await found({
                    ...label('does_not_contain', ''),
                    values: [number],
                }),
            ).toContain('light.bedroom');
        });

        it('compares a null property like any other value', async function () {
            const nickname = (operator: string, value?: string) =>
                registry('device', 'name_by_user', operator, value);

            expect(await found(nickname('is_null'))).toEqual(lamp);
            expect(await found(nickname('is_not_null'))).toEqual([
                'sensor.fridge',
            ]);
            expect(await found(nickname('is_not', 'Lamp'))).toEqual([
                ...lamp,
                'sensor.fridge',
            ]);
        });

        it.each([
            ['is_null', lamp],
            ['is_not_null', ['sensor.fridge']],
        ])('takes %s with no values', async function (operator, expected) {
            const condition = {
                condition: 'device',
                property: 'name_by_user',
                operator,
            };

            expect(await found(condition)).toEqual(expected);
        });

        it('compares a number as its text', async function () {
            for (const valueType of [T.String, T.Number]) {
                expect(
                    await found(
                        registry('floor', 'level', 'is', '0', valueType),
                    ),
                ).toEqual(inKitchen);
            }
        });

        it.each([
            ['device', 'name', 'is_not'],
            ['area', 'name', 'not_in'],
            ['floor', 'name', 'is_not'],
            ['area', 'aliases', 'does_not_contain'],
            ['device', 'name', 'is_not_null'],
        ])(
            'fails a missing %s %s whatever the operator, here %s',
            async function (condition, property, operator) {
                // No device, area or floor, or no registry entry
                const matched = await found(
                    registry(condition, property, operator, 'x'),
                );

                expect(matched).not.toContain('switch.loose');
                expect(matched).not.toContain('sun.sun');
            },
        );

        it('fails a missing property, without reading the value', async function () {
            expect(
                await found(
                    registry(
                        'device',
                        'serial_number',
                        'is_not',
                        '$error("boom")',
                        T.JSONata,
                    ),
                ),
            ).toEqual([]);
        });

        it('matches a label of the entity, its device or its area', async function () {
            const id = (operator: string, value: string) =>
                registry('label', 'label_id', operator, value);

            expect(await found(id('is', 'night'))).toEqual(['light.bedroom']);
            expect(await found(id('is', 'lighting'))).toEqual(lamp);
            expect(await found(id('is', 'food'))).toEqual(inKitchen);
        });

        it('passes a negated label only when none matches', async function () {
            expect(
                await found(
                    registry('label', 'label_id', 'not_in', 'night, food'),
                ),
            ).toEqual(['switch.loose']);
            expect(
                await found(registry('label', 'name', 'is_not', 'Lighting')),
            ).toEqual(['sensor.fridge', 'switch.loose']);
        });

        it.each([
            ['msg', 'topic'],
            ['jsonata', '$entity().state = "on" ? "Ikea" : ""'],
        ])('reads a %s value', async function (valueType, value) {
            const context = createGetEntities({ outputEmptyResults: true });
            const { send } = await sendInput(context.node, {
                topic: 'Ikea',
                payload: {
                    conditions: registry(
                        'device',
                        'manufacturer',
                        'is',
                        value,
                        valueType,
                    ),
                },
            });

            expect(ids(send.mock.calls[0][0].payload)).toEqual(
                valueType === 'msg' ? lamp : ['light.bedroom'],
            );
        });

        it('can be grouped with other conditions', async function () {
            expect(
                await found(
                    group(
                        'or',
                        group(
                            'and',
                            registry('floor', 'floor_id', 'is', 'ground'),
                            isOff,
                        ),
                        group('not', registry('area', 'name', 'is_not_null')),
                    ),
                ),
            ).toEqual(['light.kitchen', 'switch.loose', 'sun.sun']);
        });

        it.each([
            ['an unknown property', registry('area', 'floor_id', 'is', 'x')],
            ['another operator', registry('device', 'name', 'regex', 'x')],
            ['a missing value', registry('device', 'name', 'is')],
            [
                'a cast',
                { ...registry('floor', 'level', 'is', '0'), cast: 'number' },
            ],
        ])('rejects %s', async function (_, conditions) {
            const { done } = await run(conditions);

            expect(done).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    message: expect.stringContaining('invalid_conditions'),
                }),
            );
        });
    });

    it('keeps the other output types', async function () {
        const { send } = await run(isOn, { outputType: 'count' });

        expect(send.mock.calls[0][0].payload).toBe(2);
    });
});
