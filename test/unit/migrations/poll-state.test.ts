import { isMigrationArray, migrate, NodeType } from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/poll-state';
import { describe, expect, it } from 'vitest';

import { itListsConditionDifferences } from '../../helpers/upgradeNotices';

isMigrationArray(migrations);

const VERSION_UNDEFINED = {
    id: 'node.id',
    type: 'poll-state',
    name: 'label of node',
    server: 'server.id',
    updateinterval: '60',
    updateIntervalUnits: 'seconds',
    outputinitially: false,
    outputonchanged: false,
    entity_id: '',
    state_type: 'str',
    halt_if: '',
    halt_if_type: 'str',
    halt_if_compare: 'is',
    outputs: 1,
};
const VERSION_0 = {
    ...VERSION_UNDEFINED,
    version: 0,
};
const VERSION_1 = {
    ...VERSION_0,
    version: 1,
    state_type: 'str',
    halt_if_type: 'str',
    halt_if_compare: 'is',
    updateIntervalUnits: 'seconds',
};
const VERSION_2 = {
    ...VERSION_1,
    version: 2,
    updateIntervalType: 'num',
};
const VERSION_3 = {
    ...VERSION_2,
    version: 3,
    entityId: '',
    exposeAsEntityConfig: '',
    ifState: '',
    ifStateType: 'str',
    ifStateOperator: 'is',
    outputInitially: false,
    outputOnChanged: false,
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
            valueType: 'entity',
        },
        {
            property: 'topic',
            propertyType: 'msg',
            value: '',
            valueType: 'triggerId',
        },
    ],
    stateType: 'str',
    updateInterval: '60',

    // deprecated
    entity_id: undefined,
    updateinterval: undefined,
    outputinitially: undefined,
    outputonchanged: undefined,
    state_type: undefined,
    halt_if: undefined,
    halt_if_type: undefined,
    halt_if_compare: undefined,
    exposeToHomeAssistant: undefined,
    haConfig: undefined,
};

const VERSION_4 = {
    ...VERSION_3,
    version: 4,
    conditions: { condition: 'and', conditions: [] },
    ifState: undefined,
    ifStateType: undefined,
    ifStateOperator: undefined,
    stateType: undefined,
};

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

const upgrade = (check: Record<string, unknown>) =>
    migrate({ ...VERSION_3, ...check }) as any;

describe('Migrations - Poll State Node', function () {
    describe('Version 0', function () {
        it('should add version 0 to schema when no version is defined', function () {
            const migrate = migrations.find((m) => m.version === 0);
            const migratedSchema = migrate?.up(VERSION_UNDEFINED);
            expect(migratedSchema).toEqual(VERSION_0);
        });
    });

    describe('Version 1', function () {
        it('should update version 0 to version 1 setting new defaults', function () {
            const migrate = migrations.find((m) => m.version === 1);
            const migratedSchema = migrate?.up(VERSION_0);
            expect(migratedSchema).toEqual(VERSION_1);
        });
    });

    describe('Version 2', function () {
        it('should update version 1 to version 2 setting new defaults', function () {
            const migrate = migrations.find((m) => m.version === 2);
            const migratedSchema = migrate?.up(VERSION_1);
            expect(migratedSchema).toEqual(VERSION_2);
        });
    });

    describe('Version 3', function () {
        it('should update version 2 to version 3 setting new defaults', function () {
            const migrate = migrations.find((m) => m.version === 3);
            const migratedSchema = migrate?.up(VERSION_2);
            expect(migratedSchema).toEqual(VERSION_3);
        });
    });

    describe('Version 4', function () {
        it('should replace an empty If State with no conditions', function () {
            const migrate = migrations.find((m) => m.version === 4);
            const migratedSchema = migrate?.up(VERSION_3);
            expect(migratedSchema).toEqual(VERSION_4);
        });

        it.each([
            ['is', 'is'],
            ['is_not', 'is_not'],
            ['lt', 'lt'],
            ['lte', 'lte'],
            ['gt', 'gt'],
            ['gte', 'gte'],
        ])(
            'should convert the %s operator to %s',
            function (ifStateOperator, operator) {
                expect(
                    upgrade({ ifState: '5', ifStateOperator }).conditions,
                ).toStrictEqual({
                    condition: 'and',
                    conditions: [
                        leaf(operator, [{ value: '5', valueType: 'str' }]),
                    ],
                });
            },
        );

        it.each([
            ['includes', 'in'],
            ['does_not_include', 'not_in'],
        ])(
            'should convert the %s operator to %s',
            function (ifStateOperator, operator) {
                expect(
                    upgrade({ ifState: 'on, off', ifStateOperator }).conditions
                        .conditions,
                ).toStrictEqual([
                    leaf(operator, [
                        { value: 'on', valueType: 'str' },
                        { value: 'off', valueType: 'str' },
                    ]),
                ]);
            },
        );

        it('should convert the jsonata operator to a jsonata condition', function () {
            expect(
                upgrade({
                    ifState: '$entity().state = "on"',
                    ifStateType: 'jsonata',
                    ifStateOperator: 'jsonata',
                }).conditions.conditions,
            ).toStrictEqual([
                {
                    condition: 'jsonata',
                    expression: '$entity().state = "on"',
                },
            ]);
        });

        it.each([
            'str',
            'num',
            'bool',
            'jsonata',
            'msg',
            'flow',
            'global',
            'entity',
        ])('should keep the %s value type', function (ifStateType) {
            expect(
                upgrade({ ifState: '5', ifStateType }).conditions.conditions,
            ).toStrictEqual([
                leaf('is', [{ value: '5', valueType: ifStateType }]),
            ]);
        });

        it('should convert a regex value to the regex operator', function () {
            expect(
                upgrade({ ifState: '^o', ifStateType: 're' }).conditions
                    .conditions,
            ).toStrictEqual([
                leaf('regex', [{ value: '^o', valueType: 'str' }]),
            ]);
        });

        it.each([
            ['includes', 'is_true'],
            ['does_not_include', 'is_false'],
        ])(
            'should convert a Home Assistant boolean with %s to %s',
            function (ifStateOperator, operator) {
                expect(
                    upgrade({ ifStateType: 'habool', ifStateOperator })
                        .conditions.conditions,
                ).toStrictEqual([leaf(operator, [])]);
            },
        );

        it.each([
            ['str', undefined],
            ['num', 'number'],
            ['bool', 'boolean'],
            ['habool', 'ha_boolean'],
        ])(
            'should convert the %s state type to the cast %s',
            function (stateType, cast) {
                expect(
                    upgrade({ ifState: '5', stateType }).conditions.conditions,
                ).toStrictEqual([
                    leaf('is', [{ value: '5', valueType: 'str' }], cast),
                ]);
            },
        );
    });

    it('should update an undefined version to current version', function () {
        const migratedSchema = migrate(VERSION_UNDEFINED);
        expect(migratedSchema).toEqual({
            ...VERSION_4,
            version: 5,
            upgradeNotices: [],
        });
    });

    it('should convert the If State of a node from before version 3', function () {
        const migratedSchema = migrate({
            ...VERSION_UNDEFINED,
            version: 2,
            halt_if: 'on',
        }) as any;
        expect(migratedSchema.conditions.conditions).toStrictEqual([
            leaf('is', [{ value: 'on', valueType: 'str' }]),
        ]);
    });
});

describe('Upgrade notices', () => {
    itListsConditionDifferences(NodeType.PollState, 4);
});
