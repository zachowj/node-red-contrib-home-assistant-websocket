import { describe, expect, it } from 'vitest';

import { type ConditionType, isValidConditions } from './condition-types.js';
import type { ConditionNode } from './condition-utils.js';

const TYPES = ['entity', 'context', 'jsonata'] as const;

const all = (...conditions: ConditionNode[]): ConditionNode => ({
    condition: 'and',
    conditions,
});

const entity = {
    condition: 'entity',
    entity: 'light.kitchen',
    property: 'state',
    operator: 'is',
    values: [{ value: '', valueType: 'str' }],
};

const context = {
    condition: 'context',
    property: 'mode',
    propertyType: 'flow',
    operator: 'is',
    values: [{ value: 'home', valueType: 'str' }],
};

const valid = (leaf: ConditionNode) => isValidConditions(all(leaf), [...TYPES]);

describe('isValidConditions', () => {
    it('accepts complete leaves and empty groups', () => {
        const root = all(
            entity,
            context,
            { condition: 'jsonata', expression: 'true' },
            { condition: 'or', conditions: [] },
        );

        expect(isValidConditions(root, [...TYPES])).toBe(true);
    });

    it.each(['entity', 'property', 'operator'])(
        'requires the %s of an entity leaf',
        (key) => {
            expect(valid({ ...entity, [key]: '' })).toBe(false);
        },
    );

    it.each([
        ['is', 0, false],
        ['is', 1, true],
        ['between', 1, false],
        ['between', 2, true],
        ['in', 0, false],
        ['not_in', 3, true],
        ['is_true', 0, true],
        ['is_false', 0, true],
        ['is_null', 0, true],
        ['is_not_null', 0, true],
        ['does_not_contain', 0, false],
        ['does_not_contain', 1, true],
        ['nonsense', 1, false],
    ])('operator %s with %d values is valid: %s', (operator, count, ok) => {
        const values = Array.from({ length: count }, () => ({
            value: '1',
            valueType: 'num',
        }));

        expect(valid({ ...entity, operator, values })).toBe(ok);
    });

    it.each([
        ['^on$', 'str', true],
        ['(', 'str', false],
        ['', 'str', false],
        ['(', 'flow', true],
    ])('regex "%s" (%s) is valid: %s', (value, valueType, ok) => {
        const leaf = {
            ...entity,
            operator: 'regex',
            values: [{ value, valueType }],
        };

        expect(valid(leaf)).toBe(ok);
    });

    it('requires the values key, even for an operator that takes none', () => {
        const { values: _values, ...leaf } = { ...entity, operator: 'is_true' };

        expect(valid(leaf)).toBe(false);
    });

    it('requires the propertyType of a context leaf', () => {
        expect(valid({ ...context, propertyType: '' })).toBe(false);
    });

    it('checks only the value a regex reads', () => {
        const leaf = {
            ...entity,
            operator: 'regex',
            values: [
                { value: 'on', valueType: 'str' },
                { value: '(', valueType: 'str' },
            ],
        };

        expect(valid(leaf)).toBe(true);
    });

    it('requires a non-empty JSONata expression', () => {
        expect(valid({ condition: 'jsonata', expression: '  ' })).toBe(false);
    });

    it('looks inside nested groups', () => {
        const root = all({
            condition: 'not',
            conditions: [{ ...context, property: '' }],
        });

        expect(isValidConditions(root, [...TYPES])).toBe(false);
    });

    it('skips what is disabled', () => {
        const root = all(
            { ...entity, entity: '', enabled: false },
            {
                condition: 'or',
                enabled: false,
                conditions: [{ ...context, property: '' }],
            },
        );

        expect(isValidConditions(root, [...TYPES])).toBe(true);
    });

    it('checks the fields of a type the node registers', () => {
        const trigger: ConditionType = {
            value: 'trigger_entity',
            label: 'Triggering entity',
            fields: [
                {
                    type: 'select',
                    key: 'state',
                    label: 'State',
                    options: [{ value: 'new', label: 'new' }],
                },
                { type: 'property', label: 'Property' },
                { type: 'comparison' },
            ],
        };
        const leaf = {
            condition: 'trigger_entity',
            state: 'new',
            property: 'state',
            operator: 'is',
            values: [{ value: 'on', valueType: 'str' }],
        };

        expect(isValidConditions(all(leaf), [trigger])).toBe(true);
        expect(isValidConditions(all({ ...leaf, state: '' }), [trigger])).toBe(
            false,
        );
    });

    it('cannot judge a type it does not know', () => {
        expect(valid({ condition: 'sun' })).toBe(true);
    });
});
