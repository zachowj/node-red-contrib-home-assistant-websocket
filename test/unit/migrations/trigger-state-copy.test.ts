import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../packages/migrations/src/const';
import { getCurrentVersion } from '../../../packages/migrations/src/migrate';
import { copyAsEventsState } from '../../../packages/migrations/src/triggerStateCopy';

const constraint = (overrides: Record<string, unknown> = {}) => ({
    targetType: 'this_entity',
    targetValue: '',
    propertyType: 'current_state',
    propertyValue: 'new_state.state',
    comparatorType: 'is',
    comparatorValueDatatype: 'str',
    comparatorValue: 'on',
    ...overrides,
});

const triggerState = (overrides: Record<string, unknown> = {}) => ({
    name: 'Door',
    server: 'server',
    exposeAsEntityConfig: 'switch',
    entities: { entity: ['binary_sensor.door'], substring: [], regex: [] },
    constraints: [constraint()],
    customOutputs: [],
    outputInitially: true,
    stateType: 'str' as const,
    enableInput: false,
    debugEnabled: false,
    ...overrides,
});

const conditionsOf = (overrides: Record<string, unknown>) =>
    copyAsEventsState(triggerState(overrides)).node.conditions.conditions;

const lossesOf = (overrides: Record<string, unknown>) =>
    copyAsEventsState(triggerState(overrides)).losses.map((loss) => loss.key);

describe('copyAsEventsState', () => {
    it('keeps the shared settings, and turns off what trigger-state never did', () => {
        const { node } = copyAsEventsState(triggerState());

        expect(node).toMatchObject({
            type: 'server-state-changed',
            version: getCurrentVersion(NodeType.EventsState),
            name: 'Door',
            server: 'server',
            exposeAsEntityConfig: 'switch',
            entities: {
                entity: ['binary_sensor.door'],
                substring: [],
                regex: [],
            },
            outputInitially: true,
            outputs: 2,
            outputOnlyOnStateChange: false,
            for: '0',
            forType: 'num',
            forUnits: 'minutes',
            ignorePrevStateNull: false,
            ignorePrevStateUnknown: false,
            ignorePrevStateUnavailable: false,
            ignoreCurrentStateUnknown: false,
            ignoreCurrentStateUnavailable: false,
        });
    });

    it('has one output without constraints', () => {
        const { node } = copyAsEventsState(triggerState({ constraints: [] }));

        expect(node.outputs).toBe(1);
        expect(node.conditions).toEqual({ condition: 'and', conditions: [] });
    });

    it.each([
        ['current_state', 'new_state.state', 'new', 'state'],
        ['previous_state', 'old_state.state', 'old', 'state'],
        ['property', 'new_state.attributes.a', 'new', 'attributes.a'],
        ['property', 'old_state.attributes.a', 'old', 'attributes.a'],
        ['property', 'entity_id', 'new', 'entity_id'],
    ])(
        'tests the triggering entity for %s %s',
        (propertyType, propertyValue, state, property) => {
            expect(
                conditionsOf({
                    constraints: [constraint({ propertyType, propertyValue })],
                }),
            ).toEqual([
                {
                    condition: 'trigger_entity',
                    state,
                    property,
                    operator: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
            ]);
        },
    );

    it.each([
        ['current_state', 'new_state.state', 'state'],
        ['property', 'attributes.a', 'attributes.a'],
        ['property', 'context.id', 'context.id'],
    ])(
        'tests another entity for %s %s',
        (propertyType, propertyValue, property) => {
            expect(
                conditionsOf({
                    stateType: 'num',
                    constraints: [
                        constraint({
                            targetType: 'entity_id',
                            targetValue: 'sensor.other',
                            propertyType,
                            propertyValue,
                        }),
                    ],
                }),
            ).toEqual([
                {
                    condition: 'entity',
                    entity: 'sensor.other',
                    property,
                    operator: 'is',
                    values: [{ value: 'on', valueType: 'str' }],
                },
            ]);
        },
    );

    it("casts the triggering entity's state as State Type did", () => {
        expect(
            conditionsOf({
                stateType: 'num',
                constraints: [
                    constraint({
                        comparatorType: '>',
                        comparatorValueDatatype: 'num',
                        comparatorValue: '5',
                    }),
                    constraint({
                        propertyType: 'property',
                        propertyValue: 'new_state.attributes.a',
                    }),
                ],
            }),
        ).toMatchObject([
            { operator: 'gt', cast: 'number' },
            expect.not.objectContaining({ cast: expect.anything() }),
        ]);
    });

    it('turns a JSONata comparator into a JSONata condition', () => {
        expect(
            conditionsOf({
                constraints: [
                    constraint({
                        comparatorType: 'jsonata',
                        comparatorValue: '$entity().state = "on"',
                    }),
                ],
            }),
        ).toEqual([
            { condition: 'jsonata', expression: '$entity().state = "on"' },
        ]);
    });

    it.each([
        ['in_group', { comparatorType: 'in_group' }],
        [
            "another entity's previous state",
            {
                targetType: 'entity_id',
                propertyType: 'previous_state',
                propertyValue: 'old_state.state',
            },
        ],
        [
            "a path the other entity doesn't have",
            {
                targetType: 'entity_id',
                propertyValue: 'old_state.state',
            },
        ],
        [
            'an order of Home Assistant booleans',
            { comparatorType: '>', comparatorValueDatatype: 'habool' },
        ],
        [
            'a path outside the states',
            { propertyType: 'property', propertyValue: 'context.id' },
        ],
    ])('leaves out and names the constraint: %s', (_, overrides) => {
        const { node, losses } = copyAsEventsState(
            triggerState({
                constraints: [constraint(), constraint(overrides)],
            }),
        );

        expect(node.conditions.conditions).toHaveLength(1);
        expect(losses).toContainEqual({ key: 'constraint', row: 2 });
    });

    it('names only what the node loses', () => {
        expect(lossesOf({ constraints: [] })).toEqual([
            'eventData',
            'removedEntity',
        ]);
        expect(
            lossesOf({
                constraints: [
                    constraint({
                        comparatorType: 'is_not',
                        propertyValue: 'new_state.attributes.a',
                    }),
                ],
                customOutputs: [{}],
                enableInput: true,
                debugEnabled: true,
            }),
        ).toEqual([
            'customOutputs',
            'input',
            'debug',
            'failedComparators',
            'missingProperty',
            'eventData',
            'removedEntity',
        ]);
    });

    it.each([
        ['an empty JSONata constraint', { comparatorType: 'jsonata' }],
        ['an empty regex', { comparatorValueDatatype: 're' }],
    ])('leaves out, silently, what always passed: %s', (_, overrides) => {
        const settings = {
            constraints: [constraint({ comparatorValue: '', ...overrides })],
        };

        expect(conditionsOf(settings)).toEqual([]);
        expect(lossesOf(settings)).not.toContain('constraint');
    });

    it.each([
        ['an empty number', { comparatorValueDatatype: 'num' }],
        [
            'a negated empty regex',
            { comparatorValueDatatype: 're', comparatorType: 'is_not' },
        ],
    ])('names what never passed: %s', (_, overrides) => {
        expect(
            lossesOf({
                constraints: [
                    constraint({ comparatorValue: '', ...overrides }),
                ],
            }),
        ).toContain('constraint');
    });

    it.each([
        ['>', 'entity', true],
        ['>', 'num', false],
        ['is', 'jsonata', true],
        ['is', 'str', false],
    ])(
        'warns that %s with a %s value may compare differently',
        (comparatorType, comparatorValueDatatype, warns) => {
            expect(
                lossesOf({
                    constraints: [
                        constraint({
                            comparatorType,
                            comparatorValueDatatype,
                            comparatorValue: '1',
                        }),
                    ],
                }).includes('lookedUp'),
            ).toBe(warns);
        },
    );

    it('warns about an entity that may not exist', () => {
        expect(
            lossesOf({
                constraints: [
                    constraint({
                        targetType: 'entity_id',
                        targetValue: 'sensor.other',
                    }),
                ],
            }),
        ).toContain('missingEntity');
    });

    it.each([
        ['a negated regex', { comparatorValueDatatype: 're' }],
        [
            'the entity id',
            { propertyType: 'property', propertyValue: 'entity_id' },
        ],
    ])('has no missing property warning for %s', (_, overrides) => {
        expect(
            lossesOf({
                constraints: [
                    constraint({ comparatorType: 'is_not', ...overrides }),
                ],
            }),
        ).not.toContain('missingProperty');
    });
});
