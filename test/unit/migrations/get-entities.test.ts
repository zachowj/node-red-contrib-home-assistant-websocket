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
        ['a text comparison', rule('lt', 'x', { valueType: 'msg' })],
        [
            'timeSinceChangedMs with an operator that has no conversion',
            rule('includes', '1', { property: 'timeSinceChangedMs' }),
        ],
        [
            'a JSONata rule that reads timeSinceChangedMs',
            rule('jsonata', '$entity().timeSinceChangedMs > 1'),
        ],
        [
            'is not on a registry property that can be null',
            rule('is_not', 'a', {
                condition: 'device_registry',
                property: 'name_by_user',
            }),
        ],
        [
            'a rule without a condition type',
            rule('gt', 'b', { condition: undefined }),
        ],
        ['an empty regex', rule('is', '', { valueType: 're' })],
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
        ['in a list of numbers', rule('includes', '1', { valueType: 'num' })],
        [
            'a date comparison',
            rule('lt', '2027-01-01', { property: 'last_changed' }),
        ],
        [
            'a timeSinceChangedMs comparison',
            rule('gt', '60000', { property: 'timeSinceChangedMs' }),
        ],
        [
            'is not on a registry property that is never null',
            rule('is_not', 'a', {
                condition: 'area_registry',
                property: 'name',
            }),
        ],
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

    const elapsed = '$millis() - $toMillis($entity().last_changed) > 60000';
    const guarded = (value: string) =>
        `($v := ${value}; $type($v) = "string" ? $entity().last_changed < $v : false)`;

    it.each([
        [
            'a typed time since changed',
            rule('gt', '60000', { property: 'timeSinceChangedMs' }),
            elapsed,
        ],
        [
            'a typed date',
            rule('lt', 'a "b"', { property: 'last_updated' }),
            '$entity().last_updated < "a \\"b\\""',
        ],
        [
            'a msg date',
            rule('lt', 'payload.cut_off', {
                property: 'last_changed',
                valueType: 'msg',
            }),
            guarded('`payload`.`cut_off`'),
        ],
        [
            'a flow date',
            rule('<', 'cutoff', {
                property: 'last_changed',
                valueType: 'flow',
            }),
            guarded('$flowContext("cutoff")'),
        ],
        [
            'a global date in a named store',
            rule('lt', '#:(file)::cutoff', {
                property: 'last_changed',
                valueType: 'global',
            }),
            guarded('$globalContext("cutoff", "file")'),
        ],
        [
            'a msg date with the msg prefix',
            rule('lt', 'msg.payload', {
                property: 'last_changed',
                valueType: 'msg',
            }),
            guarded('`payload`'),
        ],
    ])('takes %s as a JSONata condition', (_, row, expression) => {
        expect(migrateRules([row]).conditions.conditions).toEqual([
            { condition: 'jsonata', expression },
        ]);
    });

    it('takes a list of numbers as text', () => {
        const { conditions } = migrateRules([
            rule('includes', '1, 2', { valueType: 'num' }),
        ]);

        expect(conditions.conditions).toMatchObject([
            { operator: 'in', values: [...value('1'), ...value('2')] },
        ]);
    });

    it.each([
        [
            'a msg path that is not plain',
            rule('lt', 'payload["a b"]', {
                property: 'last_changed',
                valueType: 'msg',
            }),
        ],
        [
            // Node-RED would take it for the message itself
            'a msg path through a property called msg',
            rule('lt', 'payload.msg', {
                property: 'last_changed',
                valueType: 'msg',
            }),
        ],
        [
            'a date with an operator that has no order',
            rule('is', 'x', { property: 'last_changed' }),
        ],
        [
            'time since changed compared with a word',
            rule('gt', 'soon', { property: 'timeSinceChangedMs' }),
        ],
        [
            'time since changed compared with JSONata',
            rule('gt', '1000*60', {
                property: 'timeSinceChangedMs',
                valueType: 'jsonata',
            }),
        ],
        [
            'a date compared with a number',
            rule('lt', '5', { property: 'last_changed', valueType: 'num' }),
        ],
        [
            'a text is on time since changed',
            rule('is', '5', { property: 'timeSinceChangedMs' }),
        ],
    ])('leaves %s as a comparison', (_, row) => {
        expect(migrateRules([row]).conditions.conditions).toMatchObject([
            { condition: 'trigger_entity' },
        ]);
    });
});
