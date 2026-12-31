import {
    isMigrationArray,
    migrate,
    Migration,
    NodeType,
} from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/trigger-state';
import { beforeAll, describe, expect, it } from 'vitest';

import { itListsBlankEntities, noticesOf } from '../../helpers/upgradeNotices';

isMigrationArray(migrations);

const VERSION_UNDEFINED = {
    id: 'node.id',
    type: 'trigger-state',
    name: 'label of node',
    server: 'server.id',
    entityid: 'entity.id',
    entityidfiltertype: 'exact',
    debugenabled: false,
    constraints: [
        {
            targetType: 'this_entity',
            targetValue: '',
            propertyType: 'current_state',
            propertyValue: 'new_state.state',
            comparatorType: 'is',
            comparatorValueDatatype: 'str',
            comparatorValue: 'on',
        },
    ],
    outputs: 2,
    customoutputs: [],
    outputinitially: false,
    state_type: 'str',
};
const VERSION_0 = {
    ...VERSION_UNDEFINED,
    version: 0,
};
const VERSION_1 = {
    ...VERSION_0,
    version: 1,
    inputs: 1,
    enableInput: true,
};
const VERSION_2 = {
    ...VERSION_1,
    version: 2,
};
const VERSION_3 = {
    ...VERSION_2,
    version: 3,
    entityId: 'entity.id',
    entityIdType: 'exact',
    debugEnabled: false,
    customOutputs: [],
    outputInitially: false,
    stateType: 'str',
    exposeAsEntityConfig: '',

    entityid: undefined,
    entityidfiltertype: undefined,
    debugenabled: undefined,
    customoutputs: undefined,
    outputinitially: undefined,
    state_type: undefined,
};
const VERSION_4 = {
    ...VERSION_3,
    version: 4,
    stateType: 'str',
};
const VERSION_5 = {
    ...VERSION_4,
    version: 5,
    entities: {
        entity: ['entity.id'],
        substring: [],
        regex: [],
    },
    entityId: undefined,
    entityIdType: undefined,
};

describe('Migrations - Trigger State Node', function () {
    describe('Version 0', function () {
        it('should add version 0 to schema when no version is defined', function () {
            const migrate = migrations.find((m) => m.version === 0);
            const migratedSchema = migrate?.up(VERSION_UNDEFINED);
            expect(migratedSchema).toEqual(VERSION_0);
        });
    });

    describe('Version 1', function () {
        it('should add property inputs equal to 1 and enabledInput equal to true', function () {
            const migrate = migrations.find((m) => m.version === 1);
            const migratedSchema = migrate?.up(VERSION_0);
            expect(migratedSchema).toEqual(VERSION_1);
        });
    });

    describe('Version 2', function () {
        let migrate: Migration | undefined;

        beforeAll(function () {
            migrate = migrations.find((m) => m.version === 2);
        });

        it('should add version 1 to version 2', function () {
            const migratedSchema = migrate?.up(VERSION_1);
            expect(migratedSchema).toEqual(VERSION_2);
        });

        it('should convert comma delimited entity list to array and change type to list', function () {
            const schema = {
                ...VERSION_1,
                entityid: 'entity.id,entity2.id, entity3.id',
                entityidfiltertype: 'substring',
            };
            const migratedSchema = migrate?.up(schema);
            expect(migratedSchema.entityid).toEqual([
                'entity.id',
                'entity2.id',
                'entity3.id',
            ]);
            expect(migratedSchema.entityidfiltertype).toEqual('list');
        });

        it('should only contain one entity if there is a trailing comma', function () {
            const schema = {
                ...VERSION_1,
                entityid: 'entity.id,',
                entityidfiltertype: 'substring',
            };
            const migratedSchema = migrate?.up(schema);
            expect(migratedSchema.entityid).toHaveLength(1);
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
        it('should update version 3 to version 4', function () {
            const migrate = migrations.find((m) => m.version === 4);
            const migratedSchema = migrate?.up(VERSION_3);
            expect(migratedSchema).toEqual(VERSION_4);
        });
    });

    describe('Version 5', function () {
        it('should update version 4 to version 5', function () {
            const migrate = migrations.find((m) => m.version === 5);
            const migratedSchema = migrate?.up(VERSION_4);

            expect(migratedSchema).toEqual(VERSION_5);
        });

        it('should convert a substring type to a entities substring array', function () {
            const schema = {
                ...VERSION_4,
                entityId: 'entity.id',
                entityIdType: 'substring',
            };
            const migratedSchema = migrate(schema);
            expect(migratedSchema.entities.substring).toEqual(['entity.id']);
        });

        it('should convert a regex type to a entities regex array', function () {
            const schema = {
                ...VERSION_4,
                entityId: 'entity.id',
                entityIdType: 'regex',
            };
            const migratedSchema = migrate(schema);
            expect(migratedSchema.entities.regex).toEqual(['entity.id']);
        });

        it('should convert a list type to a entities entity array', function () {
            const schema = {
                ...VERSION_4,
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

    describe('Version 6', function () {
        const up = (schema: unknown) =>
            migrations.find((m) => m.version === 6)?.up(schema) as any;

        const constraint = (
            comparatorType: string,
            comparatorValueDatatype = 'habool',
            overrides: Record<string, unknown> = {},
        ) => ({
            targetType: 'this_entity',
            targetValue: '',
            propertyType: 'current_state',
            propertyValue: 'new_state.state',
            comparatorType,
            comparatorValueDatatype,
            comparatorValue: '',
            ...overrides,
        });

        const output = (
            comparatorType: string,
            comparatorValueDataType = 'habool',
            overrides: Record<string, unknown> = {},
        ) => ({
            messageType: 'default',
            messageValue: '',
            messageValueType: 'json',
            comparatorPropertyType: 'current_state',
            comparatorPropertyValue: 'new_state.state',
            comparatorType,
            comparatorValue: '',
            comparatorValueDataType,
            ...overrides,
        });

        const config = (stateType: string, rows: any) => ({
            ...VERSION_5,
            stateType,
            constraints: [],
            customOutputs: [],
            ...rows,
        });

        it.each([
            ['is', 'includes'],
            ['is_not', 'does_not_include'],
        ])('should change %s + habool to %s', function (from, to) {
            const migratedSchema = up(
                config('str', {
                    constraints: [constraint(from)],
                    customOutputs: [output(from)],
                }),
            );

            expect(migratedSchema.version).toBe(6);
            expect(migratedSchema.constraints).toEqual([constraint(to)]);
            expect(migratedSchema.customOutputs).toEqual([output(to)]);
        });

        it.each(['str', 'habool'])(
            'should leave other rows unchanged with state type %s',
            function (stateType) {
                const rows = {
                    constraints: [
                        constraint('is', 'str'),
                        constraint('includes', 'str'),
                        constraint('<'),
                        constraint('<='),
                        constraint('>'),
                        constraint('>='),
                    ],
                    customOutputs: [output('is_not', 'str'), output('<')],
                };

                const migratedSchema = up(config(stateType, rows));

                expect(migratedSchema.constraints).toEqual(rows.constraints);
                expect(migratedSchema.customOutputs).toEqual(
                    rows.customOutputs,
                );
            },
        );

        it('should leave includes + habool unchanged when the state is not cast', function () {
            const rows = {
                constraints: [constraint('includes')],
                customOutputs: [output('does_not_include')],
            };

            const migratedSchema = up(config('str', rows));

            expect(migratedSchema.constraints).toEqual(rows.constraints);
            expect(migratedSchema.customOutputs).toEqual(rows.customOutputs);
        });

        it.each([
            ['is', 'is'],
            ['includes', 'is'],
            ['is_not', 'is_not'],
            ['does_not_include', 'is_not'],
        ])(
            'should change %s + habool on a cast state to %s true',
            function (from, to) {
                const previous = {
                    propertyType: 'previous_state',
                    propertyValue: 'old_state.state',
                };
                const onProperty = {
                    comparatorPropertyType: 'property',
                    comparatorPropertyValue: 'old_state.state',
                };
                const migratedSchema = up(
                    config('habool', {
                        constraints: [
                            constraint(from),
                            constraint(from, 'habool', previous),
                        ],
                        customOutputs: [
                            output(from),
                            output(from, 'habool', onProperty),
                        ],
                    }),
                );

                const value = { comparatorValue: 'true' };
                expect(migratedSchema.constraints).toEqual([
                    constraint(to, 'bool', value),
                    constraint(to, 'bool', { ...previous, ...value }),
                ]);
                expect(migratedSchema.customOutputs).toEqual([
                    output(to, 'bool', value),
                    output(to, 'bool', { ...onProperty, ...value }),
                ]);
            },
        );

        it('should use the not cast rules for rows that are not on a cast state', function () {
            const otherEntity = {
                targetType: 'entity_id',
                targetValue: 'sensor.other',
            };
            const attribute = {
                propertyType: 'property',
                propertyValue: 'new_state.attributes.friendly_name',
            };
            const always = {
                comparatorPropertyType: 'always',
                comparatorPropertyValue: '',
            };
            const migratedSchema = up(
                config('habool', {
                    constraints: [
                        constraint('is', 'habool', otherEntity),
                        constraint('is', 'habool', attribute),
                    ],
                    customOutputs: [output('is_not', 'habool', always)],
                }),
            );

            expect(migratedSchema.constraints).toEqual([
                constraint('includes', 'habool', otherEntity),
                constraint('includes', 'habool', attribute),
            ]);
            expect(migratedSchema.customOutputs).toEqual([
                output('does_not_include', 'habool', always),
            ]);
        });

        it.each(['str', 'habool'])(
            'should not change a migrated config with state type %s',
            function (stateType) {
                const once = up(
                    config(stateType, {
                        constraints: [constraint('is')],
                        customOutputs: [output('does_not_include')],
                    }),
                );

                expect(up(once)).toEqual(once);
            },
        );
    });

    it('should update an undefined version to current version', function () {
        const migratedSchema = migrate(VERSION_UNDEFINED);
        expect(migratedSchema).toEqual({
            ...VERSION_5,
            version: 7,
            upgradeNotices: [],
        });
    });
});

describe('Upgrade notices', () => {
    itListsBlankEntities(NodeType.TriggerState, 6);

    describe('trigger: state Home Assistant State Boolean', () => {
        const node = (stateType: string, constraint: object) => ({
            type: NodeType.TriggerState,
            version: 5,
            stateType,
            entities: { entity: ['sensor.a'], substring: [], regex: [] },
            constraints: [
                {
                    targetType: 'this_entity',
                    propertyType: 'current_state',
                    propertyValue: 'new_state.state',
                    comparatorType: 'is',
                    comparatorValueDatatype: 'str',
                    comparatorValue: 'on',
                    ...constraint,
                },
            ],
            customOutputs: [],
        });

        it.each(['is', 'is_not', 'includes'])(
            'lists a %s row with that value type',
            (comparatorType) => {
                expect(
                    noticesOf(
                        node('str', {
                            comparatorType,
                            comparatorValueDatatype: 'habool',
                        }),
                    ),
                ).toEqual(['habool-rows']);
            },
        );

        it('lists a custom output with that value type', () => {
            expect(
                noticesOf({
                    ...node('str', {}),
                    customOutputs: [
                        {
                            comparatorPropertyType: 'current_state',
                            comparatorPropertyValue: 'new_state.state',
                            comparatorType: 'is_not',
                            comparatorValueDataType: 'habool',
                        },
                    ],
                }),
            ).toEqual(['habool-rows']);
        });

        const output = (extra: object) => ({
            comparatorPropertyType: 'current_state',
            comparatorPropertyValue: 'new_state.state',
            comparatorType: 'is',
            comparatorValueDataType: 'bool',
            ...extra,
        });

        it('lists a custom output on a cast state', () => {
            expect(
                noticesOf({
                    ...node('habool', {}),
                    customOutputs: [output({})],
                }),
            ).toEqual(['habool-rows']);
        });

        it('lists none for a custom output that is always sent', () => {
            expect(
                noticesOf({
                    ...node('str', {}),
                    customOutputs: [
                        output({
                            comparatorPropertyType: 'always',
                            comparatorValueDataType: 'habool',
                        }),
                    ],
                }),
            ).toEqual([]);
        });

        it('lists none without rows or entities', () => {
            expect(
                noticesOf({ type: NodeType.TriggerState, version: 5 }),
            ).toEqual([]);
        });

        it('lists none for other rows', () => {
            expect(noticesOf(node('str', {}))).toEqual([]);
        });
    });
});
