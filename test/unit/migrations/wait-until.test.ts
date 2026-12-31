import {
    isMigrationArray,
    migrate,
    Migration,
    NodeType,
} from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/wait-until';
import { beforeAll, describe, expect, it } from 'vitest';

import { itListsConditionDifferences } from '../../helpers/upgradeNotices';

isMigrationArray(migrations);

const leaf = (
    operator: string,
    values: { value: string; valueType: string }[],
    property = 'state',
) => ({
    condition: 'trigger_entity',
    state: 'new',
    property,
    operator,
    values,
});

const VERSION_UNDEFINED = {
    id: 'node.id',
    type: 'ha-wait-until',
    name: 'label of node',
    server: 'server.id',
    outputs: 1,
    entityId: 'entity.id',
    property: 'state',
    comparator: 'is',
    value: 'on',
    valueType: 'str',
    timeout: 10,
    timeoutUnits: 'seconds',
    entityLocation: 'data',
    entityLocationType: 'msg',
};
const VERSION_0 = {
    ...VERSION_UNDEFINED,
    version: 0,
    entityIdFilterType: 'exact',
    timeoutType: 'num',
    checkCurrentState: false,
    blockInputOverrides: true,
};
const VERSION_1 = {
    ...VERSION_0,
    version: 1,
};
const VERSION_2 = {
    ...VERSION_1,
    version: 2,
    outputProperties: [
        {
            property: 'data',
            propertyType: 'msg',
            value: '',
            valueType: 'entity',
        },
    ],
    entityLocation: undefined,
    entityLocationType: undefined,
};
const VERSION_3 = {
    ...VERSION_2,
    version: 3,
    entities: {
        entity: [VERSION_UNDEFINED.entityId],
        substring: [],
        regex: [],
    },
    entityId: undefined,
    entityIdFilterType: undefined,
} as const;

const VERSION_4 = {
    ...VERSION_3,
    version: 4,
    conditions: {
        condition: 'and',
        conditions: [leaf('is', [{ value: 'on', valueType: 'str' }])],
    },
    property: undefined,
    comparator: undefined,
    value: undefined,
    valueType: undefined,
};

describe('Migrations - Wait Until Node', function () {
    describe('Version 0', function () {
        it('should add version 0 to schema when no version is defined', function () {
            const migrate = migrations.find((m) => m.version === 0);
            const migratedSchema = migrate?.up(VERSION_UNDEFINED);
            expect(migratedSchema).toEqual(VERSION_0);
        });
    });

    describe('Version 1', function () {
        let migrate: Migration | undefined;

        beforeAll(function () {
            migrate = migrations.find((m) => m.version === 1);
        });

        it('should add version 1 to version 0', function () {
            const migratedSchema = migrate?.up(VERSION_0);
            expect(migratedSchema).toEqual(VERSION_1);
        });

        it('should convert comma delimited entity list to array and change type to list', function () {
            const schema = {
                ...VERSION_0,
                entityId: 'entity.id,entity2.id, entity3.id',
                entityIdFilterType: 'substring',
            };
            const migratedSchema = migrate?.up(schema);
            expect(migratedSchema.entityId).toEqual([
                'entity.id',
                'entity2.id',
                'entity3.id',
            ]);
            expect(migratedSchema.entityIdFilterType).toEqual('list');
        });

        it('should only contain one entity if there is a trailing comma', function () {
            const schema = {
                ...VERSION_0,
                entityId: 'entity.id,',
                entityIdFilterType: 'substring',
            };
            const migratedSchema = migrate?.up(schema);
            expect(migratedSchema.entityId).toHaveLength(1);
        });
    });

    describe('Version 2', function () {
        let migrate: Migration | undefined;

        beforeAll(function () {
            migrate = migrations.find((m) => m.version === 2);
        });

        it('should change payload output to custom output format', function () {
            const migratedSchema = migrate?.up(VERSION_1);
            expect(migratedSchema).toEqual(VERSION_2);
        });

        it('should have empty output properties if entity location set to none', function () {
            const migratedSchema = migrate?.up({
                ...VERSION_1,
                entityLocationType: 'none',
            });

            expect(migratedSchema).toEqual({
                ...VERSION_2,
                outputProperties: [],
            });
        });

        it('should add version 2 to version 1', function () {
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

        it('should convert a substring type to a entities substring array', function () {
            const schema = {
                ...VERSION_2,
                entityId: 'entity.id',
                entityIdFilterType: 'substring',
            };
            const migratedSchema = migrate(schema);
            expect(migratedSchema.entities.substring).toEqual(['entity.id']);
        });

        it('should convert a regex type to a entities regex array', function () {
            const schema = {
                ...VERSION_2,
                entityId: 'entity.id',
                entityIdFilterType: 'regex',
            };
            const migratedSchema = migrate(schema);
            expect(migratedSchema.entities.regex).toEqual(['entity.id']);
        });

        it('should convert a list type to a entities entity array', function () {
            const schema = {
                ...VERSION_2,
                entityId: ['entity.id', 'entity2.id'],
                entityIdFilterType: 'list',
            };
            const migratedSchema = migrate(schema);
            expect(migratedSchema.entities.entity).toEqual([
                'entity.id',
                'entity2.id',
            ]);
        });
    });

    describe('Version 4', function () {
        const up = (comparison: Record<string, unknown>) =>
            migrations
                .find((m) => m.version === 4)
                ?.up({ ...VERSION_3, property: 'state', ...comparison })
                .conditions;
        const root = (...conditions: unknown[]) => ({
            condition: 'and',
            conditions,
        });
        const str = (value: string) => ({ value, valueType: 'str' });
        const num = (value: string) => ({ value, valueType: 'num' });

        it('should update version 3 to version 4', function () {
            const migrate = migrations.find((m) => m.version === 4);
            expect(migrate?.up(VERSION_3)).toEqual(VERSION_4);
        });

        it.each([
            ['is', str('on'), leaf('is', [str('on')])],
            ['is_not', str('on'), leaf('is_not', [str('on')])],
            ['lt', num('5'), leaf('lt', [num('5')])],
            ['lte', num('5'), leaf('lte', [num('5')])],
            ['gt', num('5'), leaf('gt', [num('5')])],
            ['gte', num('5'), leaf('gte', [num('5')])],
            ['includes', str('on, off'), leaf('in', [str('on'), str('off')])],
            [
                'does_not_include',
                str('on, off'),
                leaf('not_in', [str('on'), str('off')]),
            ],
        ])(
            'should convert the %s comparator',
            function (comparator, { value, valueType }, expected) {
                expect(up({ comparator, value, valueType })).toEqual(
                    root(expected),
                );
            },
        );

        it.each([
            ['is', 're', leaf('regex', [str('^on')])],
            [
                'is_not',
                're',
                { condition: 'not', conditions: [leaf('regex', [str('^on')])] },
            ],
            ['is', 'habool', leaf('is_true', [])],
            ['is_not', 'habool', leaf('is_false', [])],
        ])(
            'should convert %s with the %s value type',
            function (comparator, valueType, expected) {
                expect(up({ comparator, value: '^on', valueType })).toEqual(
                    root(expected),
                );
            },
        );

        it('should keep the property that was compared', function () {
            expect(
                up({
                    property: 'attributes.temperature',
                    comparator: 'gt',
                    value: '21',
                    valueType: 'num',
                }),
            ).toEqual(root(leaf('gt', [num('21')], 'attributes.temperature')));
        });

        it('should convert a jsonata comparator', function () {
            expect(
                up({
                    comparator: 'jsonata',
                    value: '$entity().state = "on"',
                    valueType: 'jsonata',
                }),
            ).toEqual(
                root({
                    condition: 'jsonata',
                    expression: '$entity().state = "on"',
                }),
            );
        });

        // A blank expression always passed
        it('should give no conditions for a blank jsonata expression', function () {
            expect(
                up({ comparator: 'jsonata', value: '', valueType: 'jsonata' }),
            ).toEqual(root());
        });

        // A blank value was compared too
        it('should keep a comparison with a blank value', function () {
            expect(
                up({ comparator: 'is', value: '', valueType: 'str' }),
            ).toEqual(root(leaf('is', [str('')])));
        });
    });

    it('should update an undefined version to current version', function () {
        const migratedSchema = migrate(VERSION_UNDEFINED);
        expect(migratedSchema).toEqual({
            ...VERSION_4,
            version: 5,
            upgradeNotices: [],
        });
    });
});

describe('Upgrade notices', () => {
    itListsConditionDifferences(NodeType.WaitUntil, 4);
});
