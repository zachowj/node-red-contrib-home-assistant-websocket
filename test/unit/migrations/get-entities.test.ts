import { isMigrationArray, migrate, NodeType } from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/get-entities';
import { describe, expect, it } from 'vitest';

import { noticesOf } from '../../helpers/upgradeNotices';

isMigrationArray(migrations);

const rule = (logic: string, value: string, extra = {}) => ({
    condition: 'state_object',
    property: 'state',
    logic,
    value,
    valueType: 'str',
    ...extra,
});

const VERSION_UNDEFINED = {
    id: 'node.id',
    type: 'ha-get-entities',
    name: 'label of node',
    server: 'server.id',
    rules: [{ property: '', logic: 'is', value: '', valueType: 'str' }],
    output_type: 'array',
    output_empty_results: false,
    output_location_type: 'msg',
    output_location: 'payload',
    output_results_count: 1,
};
const VERSION_0 = {
    ...VERSION_UNDEFINED,
    version: 0,
};
const VERSION_1 = {
    ...VERSION_0,
    version: 1,
    outputType: 'array',
    outputEmptyResults: false,
    outputLocationType: 'msg',
    outputLocation: 'payload',
    outputResultsCount: 1,
    // deprecated
    output_type: undefined,
    output_empty_results: undefined,
    output_location_type: undefined,
    output_location: undefined,
    output_results_count: undefined,
};

describe('Migrations - Get Entities Node', function () {
    describe('Version 0', function () {
        it('should add version 0 to schema when no version is defined', function () {
            const migrate = migrations.find((m) => m.version === 0);
            const migratedSchema = migrate?.up(VERSION_UNDEFINED);
            expect(migratedSchema).toEqual(VERSION_0);
        });
    });

    describe('Version 1', function () {
        it('should update version 0 to version 1', function () {
            const migrate = migrations.find((m) => m.version === 1);
            const migratedSchema = migrate?.up(VERSION_0);
            expect(migratedSchema).toEqual(VERSION_1);
        });
    });

    it('should update an undefined version to current version', function () {
        const migratedSchema = migrate(VERSION_UNDEFINED);
        expect(migratedSchema).toEqual({
            ...VERSION_1,
            version: 3,
            upgradeNotices: [],
            rules: undefined,
            conditions: {
                condition: 'and',
                conditions: [
                    {
                        condition: 'trigger_entity',
                        state: 'new',
                        property: '',
                        operator: 'is',
                        values: [{ value: '', valueType: 'str' }],
                    },
                ],
            },
        });
    });
});

describe('Upgrade notices', () => {
    const node = (...rules: unknown[]) => ({
        type: NodeType.GetEntities,
        version: 1,
        rules,
    });

    it.each([
        ['a date comparison', rule('lt', 'x', { valueType: 'msg' })],
        [
            'a rule without a condition type',
            rule('gt', 'b', { condition: undefined }),
        ],
        ['an empty regex', rule('is', '', { valueType: 're' })],
        ['in a list of numbers', rule('includes', '1', { valueType: 'num' })],
        [
            'starts with on an attribute',
            rule('starts_with', 'a', { property: 'attributes.x' }),
        ],
        [
            'an affected rule beside an unaffected one',
            [
                rule('starts_with', 'light.', { property: 'entity_id' }),
                rule('gt', 'b'),
            ],
        ],
        [
            'a label rule with is not',
            rule('is_not', 'a', { condition: 'label_registry' }),
        ],
        [
            'a label rule with does not include',
            rule('does_not_include', 'a', { condition: 'label_registry' }),
        ],
    ])('lists %s', (_, rows) => {
        expect(noticesOf(node(...[rows].flat()))).toEqual(['state-rules']);
    });

    it.each([
        ['a text rule', rule('is', 'on')],
        [
            'starts with on the entity ID',
            rule('starts_with', 'light.', { property: 'entity_id' }),
        ],
        [
            'is not on a missing attribute, which failed before too',
            rule('is_not', 'a', { property: 'attributes.x' }),
        ],
        ['in group', rule('in_group', 'group.a')],
        ['JSONata', rule('jsonata', 'true')],
        ['a registry rule', rule('gt', 'b', { condition: 'area_registry' })],
        [
            'a label rule that names what to find',
            rule('is', 'a', { condition: 'label_registry' }),
        ],
    ])('lists none for %s', (_, row) => {
        expect(noticesOf(node(row))).toEqual([]);
    });

    it('lists none without rules', () => {
        expect(noticesOf({ type: NodeType.GetEntities, version: 1 })).toEqual(
            [],
        );
    });
});

describe('get entities rules become conditions', () => {
    const migrateRules = (rules?: unknown[]) =>
        migrate({
            type: NodeType.GetEntities,
            version: 2,
            upgradeNotices: [],
            rules,
        } as never) as unknown as Record<string, any>;
    const value = (value: string, valueType = 'str') => [{ value, valueType }];

    it('writes the conditions in the order the rules are tested in', () => {
        const node = migrateRules([
            rule('is', 'Ground', {
                condition: 'floor_registry',
                property: 'name',
            }),
            rule('is', 'on'),
            rule('jsonata', 'true'),
            rule('cont', 'a', {
                condition: 'label_registry',
                property: 'name',
            }),
        ]);

        expect(node.version).toBe(3);
        expect(node.rules).toBeUndefined();
        expect(node.upgradeNotices).toEqual([]);
        expect(node.conditions).toEqual({
            condition: 'and',
            conditions: [
                {
                    condition: 'label',
                    property: 'name',
                    operator: 'contains',
                    values: value('a'),
                },
                {
                    condition: 'trigger_entity',
                    state: 'new',
                    property: 'state',
                    operator: 'is',
                    values: value('on'),
                },
                { condition: 'jsonata', expression: 'true' },
                {
                    condition: 'floor',
                    property: 'name',
                    operator: 'is',
                    values: value('Ground'),
                },
            ],
        });
    });

    it.each([
        ['cont', 'aliases', 'in'],
        ['does_not_cont', 'aliases', 'not_in'],
        // A text is searched
        ['cont', 'name', 'contains'],
        ['does_not_cont', 'name', 'does_not_contain'],
    ])('takes %s on %s as %s', (logic, property, operator) => {
        const { conditions } = migrateRules([
            rule(logic, 'Lounge', { condition: 'area_registry', property }),
        ]);

        expect(conditions.conditions).toEqual([
            {
                condition: 'area',
                property,
                operator,
                values: value('Lounge'),
            },
        ]);
    });

    it('leaves contains on a level, which the editor no longer offers', () => {
        const { conditions } = migrateRules([
            rule('cont', '1', {
                condition: 'floor_registry',
                property: 'level',
            }),
        ]);

        expect(conditions.conditions).toMatchObject([
            { condition: 'floor', property: 'level', operator: 'contains' },
        ]);
    });

    it('takes a rule with no condition type as a state rule', () => {
        const { conditions } = migrateRules([
            rule('is', 'Kitchen', {
                condition: 'area_registry',
                property: 'name',
            }),
            rule('is', 'on', { condition: undefined }),
        ]);

        expect(conditions.conditions).toMatchObject([
            { condition: 'trigger_entity' },
            { condition: 'area' },
        ]);
    });

    it('keeps the error of a blank JSONata expression', () => {
        const { conditions } = migrateRules([rule('jsonata', ' ')]);

        expect(conditions.conditions).toEqual([
            { condition: 'jsonata', expression: ' /**/' },
        ]);
    });

    it('makes a rule of no known kind one that finds nothing', () => {
        const { conditions } = migrateRules([
            rule('is', 'x', { condition: 'zone_registry' }),
        ]);

        expect(conditions.conditions).toEqual([
            { condition: 'device', property: '', operator: 'is', values: [] },
        ]);
    });

    it.each([
        ['no rules', []],
        ['a node that never saved any', undefined],
    ])('gives an empty root group for %s', (_, rules) => {
        expect(migrateRules(rules).conditions).toEqual({
            condition: 'and',
            conditions: [],
        });
    });
});
