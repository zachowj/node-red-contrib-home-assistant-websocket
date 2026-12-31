import {
    isMigrationArray,
    migrate,
    Migration,
    NodeType,
} from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/events-state';
import { beforeAll, describe, expect, it } from 'vitest';

import {
    itListsBlankEntities,
    itListsConditionDifferences,
    noticesOf,
} from '../../helpers/upgradeNotices';

isMigrationArray(migrations);

const VERSION_UNDEFINED = {
    id: 'node.id',
    type: 'server-state-changed',
    name: 'label of node',
    server: 'server.id',
    entityidfilter: '',
    entityidfiltertype: 'exact',
    outputinitially: false,
    haltifstate: '',
    outputs: 1,
    output_only_on_state_change: true,
};
const VERSION_0 = {
    ...VERSION_UNDEFINED,
    version: 0,
    state_type: 'str',
    halt_if_type: 'str',
    halt_if_compare: 'is',
};
const VERSION_1 = {
    ...VERSION_0,
    version: 1,
    ignorePrevStateNull: false,
    ignorePrevStateUnknown: false,
    ignorePrevStateUnavailable: false,
    ignoreCurrentStateUnknown: false,
    ignoreCurrentStateUnavailable: false,
};
const VERSION_2 = {
    ...VERSION_1,
    version: 2,
    for: '0',
    forType: 'num',
    forUnits: 'minutes',
};
const VERSION_3 = {
    ...VERSION_2,
    version: 3,
    outputProperties: [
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
            valueType: 'eventData',
        },
        {
            property: 'topic',
            propertyType: 'msg',
            value: '',
            valueType: 'triggerId',
        },
    ],
};
const VERSION_4 = {
    ...VERSION_3,
    version: 4,
};
const VERSION_5 = {
    ...VERSION_4,
    version: 5,
    entityId: VERSION_UNDEFINED.entityidfilter,
    entityIdType: VERSION_UNDEFINED.entityidfiltertype,
    ifState: VERSION_UNDEFINED.haltifstate,
    ifStateType: VERSION_0.halt_if_type,
    ifStateOperator: VERSION_0.halt_if_compare,
    outputInitially: VERSION_UNDEFINED.outputinitially,
    stateType: VERSION_0.state_type,
    outputOnlyOnStateChange: VERSION_UNDEFINED.output_only_on_state_change,
    exposeAsEntityConfig: '',

    entityidfilter: undefined,
    entityidfiltertype: undefined,
    haltifstate: undefined,
    halt_if_type: undefined,
    halt_if_compare: undefined,
    outputinitially: undefined,
    state_type: undefined,
    output_only_on_state_change: undefined,
    exposeToHomeAssistant: undefined,
    haConfig: undefined,
};
const VERSION_6 = {
    ...VERSION_5,
    version: 6,
    entities: {
        entity: [VERSION_UNDEFINED.entityidfilter],
        substring: [],
        regex: [],
    },
    entityId: undefined,
    entityIdType: undefined,
};

const VERSION_7 = {
    ...VERSION_6,
    version: 7,
    conditions: { condition: 'and', conditions: [] },
    ifState: undefined,
    ifStateType: undefined,
    ifStateOperator: undefined,
    stateType: undefined,
};

describe('Migrations - Events: State Node', function () {
    describe('Version 0', function () {
        it('should add version 0 to schema when no version is defined', function () {
            const migrate = migrations.find((m) => m.version === 0);
            const migratedSchema = migrate?.up(VERSION_UNDEFINED);

            expect(migratedSchema).toEqual(VERSION_0);
        });

        it(`should only set defaults if property is undefined for state_type, halt_if_type, and half_if_compare`, function () {
            const schema = {
                ...VERSION_UNDEFINED,
                state_type: 'num',
                half_if_compare: 'is not',
                halt_if_type: 'num',
            };
            const expectedSchema = {
                ...VERSION_0,
                state_type: 'num',
                half_if_compare: 'is not',
                halt_if_type: 'num',
            };
            const migrate = migrations.find((m) => m.version === 0);
            const migratedSchema = migrate?.up(schema);

            expect(migratedSchema).toEqual(expectedSchema);
        });
    });

    describe('Version 1', function () {
        it('should update version 0 to version 1', function () {
            const migrate = migrations.find((m) => m.version === 1);
            const migratedSchema = migrate?.up(VERSION_0);

            expect(migratedSchema).toEqual(VERSION_1);
        });
    });

    describe('Version 2', function () {
        it('should update version 1 to version 2', function () {
            const migrate = migrations.find((m) => m.version === 2);
            const migratedSchema = migrate?.up(VERSION_1);

            expect(migratedSchema).toEqual(VERSION_2);
        });
    });

    describe('Version 3', function () {
        it('should update version 2 to version 3', function () {
            const migrate = migrations.find((m) => m.version === 3);
            const migratedSchema = migrate?.up(VERSION_2);

            expect(migratedSchema).toEqual(VERSION_3);
        });
    });

    describe('Version 4', function () {
        let migrate: Migration | undefined;

        beforeAll(function () {
            migrate = migrations.find((m) => m.version === 4);
        });

        it('should add version 3 to version 4', function () {
            const migratedSchema = migrate?.up(VERSION_3);
            expect(migratedSchema).toEqual(VERSION_4);
        });

        it('should convert comma delimited entity list to array and change type to list', function () {
            const schema = {
                ...VERSION_3,
                entityidfilter: 'entity.id,entity2.id, entity3.id',
                entityidfiltertype: 'substring',
            };
            const migratedSchema = migrate?.up(schema);
            expect(migratedSchema.entityidfilter).toEqual([
                'entity.id',
                'entity2.id',
                'entity3.id',
            ]);
            expect(migratedSchema.entityidfiltertype).toEqual('list');
        });

        it('should only contain one entity if there is a trailing comma', function () {
            const schema = {
                ...VERSION_3,
                entityidfilter: 'entity.id,',
                entityidfiltertype: 'substring',
            };
            const migratedSchema = migrate?.up(schema);
            expect(migratedSchema.entityidfilter).toHaveLength(1);
        });
    });

    describe('Version 5', function () {
        it('should update version 4 to version 5', function () {
            const migrate = migrations.find((m) => m.version === 5);
            const migratedSchema = migrate?.up(VERSION_4);

            expect(migratedSchema).toEqual(VERSION_5);
        });
    });

    describe('Version 6', function () {
        it('should update version 5 to version 6', function () {
            const migrate = migrations.find((m) => m.version === 6);
            const migratedSchema = migrate?.up(VERSION_5);

            expect(migratedSchema).toEqual(VERSION_6);
        });

        it('should convert a substring type to a entities substring array', function () {
            const schema = {
                ...VERSION_5,
                entityId: 'entity.id',
                entityIdType: 'substring',
            };
            const migratedSchema = migrate(schema);
            expect(migratedSchema.entities.substring).toEqual(['entity.id']);
        });

        it('should convert a regex type to a entities regex array', function () {
            const schema = {
                ...VERSION_5,
                entityId: 'entity.id',
                entityIdType: 'regex',
            };
            const migratedSchema = migrate(schema);
            expect(migratedSchema.entities.regex).toEqual(['entity.id']);
        });

        it('should convert a list type to a entities entity array', function () {
            const schema = {
                ...VERSION_5,
                entityId: ['entity.id', 'entity2.id'],
                entityIdType: 'list',
            };
            const migratedSchema = migrate(schema);
            expect(migratedSchema.entities.entity).toEqual([
                'entity.id',
                'entity2.id',
            ]);
        });
    });

    describe('Version 7', function () {
        const up = (overrides: Record<string, unknown>) =>
            migrations
                .find((m) => m.version === 7)
                ?.up({ ...VERSION_6, ...overrides });

        const empty = { condition: 'and', conditions: [] };
        const root = (leaf: unknown) => ({
            condition: 'and',
            conditions: [leaf],
        });
        const leaf = (
            operator: string,
            values: { value: string; valueType: string }[],
            cast?: string,
        ) => ({
            condition: 'trigger_entity',
            state: 'new',
            property: 'state',
            operator,
            values,
            ...(cast && { cast }),
        });
        const str = (value: string) => ({ value, valueType: 'str' });

        it('should update version 6 to version 7 and delete the old fields', function () {
            expect(
                migrations.find((m) => m.version === 7)?.up(VERSION_6),
            ).toStrictEqual(VERSION_7);
        });

        it('should convert an empty ifState to an empty root', function () {
            const migrated = up({ ifState: '', stateType: 'num' });

            expect(migrated.conditions).toStrictEqual(empty);
        });

        it.each([
            ['str', undefined],
            ['num', 'number'],
            ['bool', 'boolean'],
            ['habool', 'ha_boolean'],
        ])(
            'should convert a %s state type to the cast %s',
            function (stateType, cast) {
                const migrated = up({ ifState: 'on', stateType });

                expect(migrated.conditions).toStrictEqual(
                    root(leaf('is', [str('on')], cast)),
                );
            },
        );

        it.each([
            ['is', 'is'],
            ['is_not', 'is_not'],
            ['lt', 'lt'],
            ['lte', 'lte'],
            ['gt', 'gt'],
            ['gte', 'gte'],
            ['less_than', 'lt'],
            ['greater_than', 'gt'],
        ])('should convert the %s operator to %s', function (from, to) {
            const migrated = up({ ifState: '5', ifStateOperator: from });

            expect(migrated.conditions).toStrictEqual(
                root(leaf(to, [str('5')])),
            );
        });

        it.each([
            ['includes', 'in'],
            ['does_not_include', 'not_in'],
        ])(
            'should convert %s to %s with a value per list item',
            function (from, to) {
                const migrated = up({
                    ifState: 'on, off ,home',
                    ifStateOperator: from,
                });

                expect(migrated.conditions).toStrictEqual(
                    root(leaf(to, [str('on'), str('off'), str('home')])),
                );
            },
        );

        it('should not split the value of a list operator that is looked up', function () {
            const migrated = up({
                ifState: 'a,b',
                ifStateType: 'flow',
                ifStateOperator: 'includes',
            });

            expect(migrated.conditions).toStrictEqual(
                root(leaf('in', [{ value: 'a,b', valueType: 'flow' }])),
            );
        });

        it.each([
            ['is', 'is_true'],
            ['includes', 'is_true'],
            ['is_not', 'is_false'],
            ['does_not_include', 'is_false'],
        ])(
            'should convert habool with the %s operator to %s',
            function (from, to) {
                const migrated = up({
                    ifState: '',
                    ifStateType: 'habool',
                    ifStateOperator: from,
                    stateType: 'habool',
                });

                expect(migrated.conditions).toStrictEqual(
                    root(leaf(to, [], 'ha_boolean')),
                );
            },
        );

        it('should convert is with a regex value to the regex operator', function () {
            const migrated = up({ ifState: '^o', ifStateType: 're' });

            expect(migrated.conditions).toStrictEqual(
                root(leaf('regex', [str('^o')])),
            );
        });

        it('should convert is_not with a regex value to a not group', function () {
            const migrated = up({
                ifState: '^o',
                ifStateType: 're',
                ifStateOperator: 'is_not',
            });

            expect(migrated.conditions).toStrictEqual(
                root({
                    condition: 'not',
                    conditions: [leaf('regex', [str('^o')])],
                }),
            );
        });

        it('should convert the jsonata operator to a jsonata condition', function () {
            const migrated = up({
                ifState: '$entity().state = "on"',
                ifStateType: 'jsonata',
                ifStateOperator: 'jsonata',
                stateType: 'num',
            });

            expect(migrated.conditions).toStrictEqual(
                root({
                    condition: 'jsonata',
                    expression: '$entity().state = "on"',
                }),
            );
        });

        it.each(['entity', 'flow', 'global', 'jsonata', 'str', 'num', 'bool'])(
            'should keep the %s value type',
            function (ifStateType) {
                const migrated = up({ ifState: 'value', ifStateType });

                expect(migrated.conditions).toStrictEqual(
                    root(
                        leaf('is', [
                            { value: 'value', valueType: ifStateType },
                        ]),
                    ),
                );
            },
        );
    });

    it('should update an undefined version to current version', function () {
        const migratedSchema = migrate(VERSION_UNDEFINED);
        expect(migratedSchema).toEqual({
            ...VERSION_7,
            version: 9,
            upgradeNotices: ['blank-entity'],
        });
    });
});

describe('Migrations - Events: State Node, pre-1.0 For', function () {
    const condition = {
        condition: 'trigger_entity',
        property: 'state',
        operator: 'is',
        values: [{ value: 'on', valueType: 'str' }],
    };
    const upgrade = (overrides: Record<string, unknown>) =>
        migrations
            .find((m) => m.version === 8)
            ?.up({
                ...VERSION_7,
                conditions: { condition: 'and', conditions: [condition] },
                for: '5',
                ...overrides,
            }) as any;

    it.each([
        ['a number above 0', { for: '5' }],
        ['a flow variable', { for: 'wait', forType: 'flow' }],
        ['a global variable', { for: 'wait', forType: 'global' }],
        ['an expression', { for: '1 + 1', forType: 'jsonata' }],
    ])('is turned on for %s', function (_name, overrides) {
        expect(upgrade(overrides)).toMatchObject({
            version: 8,
            pre1For: true,
        });
    });

    it.each([
        ['a For of 0', { for: '0' }],
        ['a blank For', { for: '' }],
        ['a blank variable', { for: '', forType: 'flow' }],
        ['no conditions', { conditions: { condition: 'and', conditions: [] } }],
        [
            'only disabled conditions',
            {
                conditions: {
                    condition: 'and',
                    conditions: [{ ...condition, enabled: false }],
                },
            },
        ],
    ])('is left off with %s', function (_name, overrides) {
        const upgraded = upgrade(overrides);

        expect(upgraded.version).toBe(8);
        expect(upgraded).not.toHaveProperty('pre1For');
    });
});

describe('Upgrade notices', () => {
    itListsConditionDifferences(NodeType.EventsState, 8);
    itListsBlankEntities(NodeType.EventsState, 8);

    it('lists a node with Use pre-1.0 For, while it is on', () => {
        const node = {
            type: NodeType.EventsState,
            version: 9,
            pre1For: true,
        };

        expect(noticesOf(node)).toEqual(['pre1-for']);
        expect(noticesOf({ ...node, pre1For: false })).toEqual([]);
    });
});
