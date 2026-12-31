import {
    isMigrationArray,
    migrate,
    Migration,
    NodeType,
} from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/current-state';
import { beforeAll, describe, expect, it } from 'vitest';

import {
    itListsConditionDifferences,
    noticesOf,
} from '../../helpers/upgradeNotices';

isMigrationArray(migrations);

const VERSION_UNDEFINED = {
    type: 'api-current-state',
    halt_if: '',
    halt_if_type: 'str',
    halt_if_compare: 'is',
    entity_id: '',
    override_topic: true,
    override_data: true,
};
const VERSION_0 = {
    ...VERSION_UNDEFINED,
    version: 0,
};
const VERSION_1 = {
    ...VERSION_0,
    version: 1,
    entity_location: 'data',
    override_data: 'msg',
    override_payload: 'msg',
    state_location: 'payload',
    state_type: 'str',
    blockInputOverrides: false,
};
const VERSION_2 = {
    ...VERSION_1,
    version: 2,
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
    override_topic: undefined,
    entity_location: undefined,
    override_data: undefined,
    override_payload: undefined,
    state_location: undefined,
};
const VERSION_3 = {
    ...VERSION_2,
    version: 3,
    for: 0,
    forType: 'num',
    forUnits: 'minutes',
};

const VERSION_4 = {
    ...VERSION_3,
    version: 4,
    conditions: { condition: 'and', conditions: [] },
    halt_if: undefined,
    halt_if_type: undefined,
    halt_if_compare: undefined,
    state_type: undefined,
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

const conditionsOf = (check: Record<string, unknown>) =>
    upgrade(check).conditions.conditions;

describe('Migrations - Current State Node', function () {
    describe('version 0', function () {
        it('should update undefined version to version 0', function () {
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

        it('should update version 0 to version 1', function () {
            const migratedSchema = migrate?.up(VERSION_0);

            expect(migratedSchema).toEqual(VERSION_1);
        });

        it('should set override_payload and override_data to none when each is false', function () {
            const schema = {
                ...VERSION_UNDEFINED,
                override_payload: false,
                override_data: false,
            };
            const expectedSchema = {
                ...VERSION_1,
                override_payload: 'none',
                override_data: 'none',
            };
            const migratedSchema = migrate?.up(schema);

            expect(migratedSchema).toEqual(expectedSchema);
        });
    });

    describe('Version 2', function () {
        let migrate: Migration | undefined;

        beforeAll(function () {
            migrate = migrations.find((m) => m.version === 2);
        });

        it('should update version 1 to version 2', function () {
            const migratedSchema = migrate?.up(VERSION_1);

            expect(migratedSchema).toEqual(VERSION_2);
        });

        it('should set outputProperties to emtpy array', function () {
            const schema = {
                ...VERSION_1,
                override_data: 'none',
                override_payload: 'none',
                override_topic: false,
            };
            const expectedSchema = {
                ...VERSION_2,
                outputProperties: [],
            };
            const migratedSchema = migrate?.up(schema);

            expect(migratedSchema).toEqual(expectedSchema);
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
            function (compare, operator) {
                expect(
                    upgrade({ halt_if: '5', halt_if_compare: compare })
                        .conditions,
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
            function (compare, operator) {
                expect(
                    conditionsOf({
                        halt_if: 'on, off',
                        halt_if_compare: compare,
                    }),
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
                conditionsOf({
                    halt_if: '$entity().state = "on"',
                    halt_if_type: 'jsonata',
                    halt_if_compare: 'jsonata',
                }),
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
        ])('should keep the %s value type', function (valueType) {
            expect(
                conditionsOf({ halt_if: '5', halt_if_type: valueType }),
            ).toStrictEqual([leaf('is', [{ value: '5', valueType }])]);
        });

        it.each([
            ['is', 'is_true'],
            ['is_not', 'is_false'],
        ])(
            'should convert the Home Assistant boolean type with %s',
            function (compare, operator) {
                expect(
                    conditionsOf({
                        halt_if_type: 'habool',
                        halt_if_compare: compare,
                    }),
                ).toStrictEqual([leaf(operator, [])]);
            },
        );

        it('should convert the regex value type', function () {
            const check = { halt_if: '^o', halt_if_type: 're' };
            const regex = leaf('regex', [{ value: '^o', valueType: 'str' }]);

            expect(conditionsOf(check)).toStrictEqual([regex]);
            expect(
                conditionsOf({ ...check, halt_if_compare: 'is_not' }),
            ).toStrictEqual([{ condition: 'not', conditions: [regex] }]);
        });

        it.each([
            ['str', undefined],
            ['num', 'number'],
            ['bool', 'boolean'],
            ['habool', 'ha_boolean'],
        ])(
            'should convert the %s state type to a cast',
            function (stateType, cast) {
                expect(
                    conditionsOf({ halt_if: '5', state_type: stateType }),
                ).toStrictEqual([
                    leaf('is', [{ value: '5', valueType: 'str' }], cast),
                ]);
            },
        );

        it.each(['is', 'is_not', 'includes', 'does_not_include'])(
            'should keep the For of the %s operator',
            function (compare) {
                expect(
                    upgrade({ halt_if_compare: compare, for: '5' }),
                ).toMatchObject({ for: '5' });
            },
        );

        it.each(['lt', 'gt', 'cont', 'starts_with', 'jsonata'])(
            'should clear the For that the %s operator ignored',
            function (compare) {
                expect(
                    upgrade({
                        halt_if: 'x',
                        halt_if_compare: compare,
                        for: 'wait',
                        forType: 'flow',
                    }),
                ).toMatchObject({ for: '0', forType: 'num' });
            },
        );

        it('should leave the For properties alone', function () {
            expect(
                upgrade({ for: '5', forType: 'msg', forUnits: 'hours' }),
            ).toMatchObject({ for: '5', forType: 'msg', forUnits: 'hours' });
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
    itListsConditionDifferences(NodeType.CurrentState, 4);

    it('lists a check saved as If State', () => {
        expect(
            noticesOf({
                type: NodeType.CurrentState,
                version: 3,
                halt_if: 'b',
                halt_if_type: 'str',
                halt_if_compare: 'gt',
                state_type: 'str',
            }),
        ).toEqual(['conditions']);
    });

    it('lists none for State Type without a check', () => {
        expect(
            noticesOf({
                type: NodeType.CurrentState,
                version: 3,
                halt_if: '',
                halt_if_type: 'str',
                halt_if_compare: 'is',
                state_type: 'num',
            }),
        ).toEqual([]);
    });
});
