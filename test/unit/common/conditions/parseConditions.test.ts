import { NodeAPI } from 'node-red';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { parseConditions } from '../../../../src/common/conditions/parseConditions';
import { setRED } from '../../../../src/globals';

const compile = vi.fn((expression: string) => {
    if (expression === 'bad(') throw new Error('Syntax error');
});
const parse = (value: unknown) => parseConditions(value, compile);

const value = (v: string, valueType = 'str') => ({ value: v, valueType });
const leaf = (overrides: Record<string, unknown> = {}) => ({
    condition: 'trigger_entity',
    property: 'state',
    operator: 'is',
    values: [value('on')],
    ...overrides,
});
const and = (...conditions: unknown[]) => ({ condition: 'and', conditions });

beforeAll(() => {
    setRED({ _: (key: string) => key } as unknown as NodeAPI);
});

describe('parseConditions', () => {
    it('keeps a tree', () => {
        const tree = {
            condition: 'or',
            conditions: [leaf({ state: 'new' })],
        };
        expect(parse(tree)).toEqual(tree);
    });

    it('allows a registry condition for get entities only', () => {
        const area = {
            condition: 'area',
            property: 'name',
            operator: 'is',
            values: [value('Kitchen')],
        };
        expect(
            parseConditions(area, compile, { forGetEntities: true }),
        ).toEqual(and(area));
        expect(() => parse(area)).toThrow('invalid_conditions');
    });

    it('wraps a single condition', () => {
        expect(parse(leaf())).toEqual(and(leaf()));
    });

    it('requires all of a list of conditions', () => {
        const list = [leaf(), { condition: 'jsonata', expression: 'true' }];
        expect(parse(list)).toEqual(and(...list));
    });

    it.each([
        ['no conditions', []],
        ['an empty group', and()],
        [
            'every value type',
            leaf({
                operator: 'in',
                values: [
                    'str',
                    'num',
                    'bool',
                    'msg',
                    'flow',
                    'global',
                    'jsonata',
                    'entity',
                ].map((type) => value('a', type)),
            }),
        ],
        ['no values', leaf({ operator: 'is_true', values: [] })],
        ['is null', leaf({ operator: 'is_null', values: [] })],
        ['is not null', leaf({ operator: 'is_not_null', values: [] })],
        ['does not contain', leaf({ operator: 'does_not_contain' })],
        [
            'two values',
            leaf({
                operator: 'between',
                values: [value('1', 'num'), value('2', 'num')],
            }),
        ],
        ['a cast', leaf({ cast: 'number' })],
        [
            'an entity condition',
            leaf({ condition: 'entity', entity: 'light.a' }),
        ],
        [
            'a context condition',
            leaf({ condition: 'context', propertyType: 'msg' }),
        ],
        [
            'an incomplete disabled condition',
            and({ condition: 'entity', enabled: false }),
        ],
        ['unknown keys', leaf({ extra: true })],
    ])('accepts %s', (_name, input) => {
        expect(() => parse(input)).not.toThrow();
    });

    it.each([
        ['nothing', null],
        ['a string', 'state is on'],
        ['an empty object', {}],
        ['an unknown condition', leaf({ condition: 'xor' })],
        ['a group without conditions', { condition: 'and' }],
        ['an invalid child', and(leaf({ operator: 'nope' }))],
        ['a value that is not an object', leaf({ values: ['on'] })],
        ['no property', leaf({ property: undefined })],
        ['no operator', leaf({ operator: undefined })],
        ['no values', leaf({ values: undefined })],
        ['too few values', leaf({ operator: 'between' })],
        ['an empty list of values', leaf({ operator: 'in', values: [] })],
        [
            'a number as a value',
            leaf({ values: [{ value: 1, valueType: 'num' }] }),
        ],
        ['an unknown value type', leaf({ values: [value('a', 're')] })],
        ['the previous state', leaf({ state: 'old' })],
        ['an unknown cast', leaf({ cast: 'date' })],
        ['no entity', leaf({ condition: 'entity' })],
        [
            'an unknown context',
            leaf({ condition: 'context', propertyType: 'env' }),
        ],
        ['a blank expression', { condition: 'jsonata', expression: ' ' }],
        [
            'an expression that does not compile',
            { condition: 'jsonata', expression: 'bad(' },
        ],
        [
            'a value expression that does not compile',
            leaf({ values: [value('bad(', 'jsonata')] }),
        ],
        ['an invalid regex', leaf({ operator: 'regex', values: [value('(')] })],
        ['a blank regex', leaf({ operator: 'regex', values: [value('')] })],
    ])('rejects %s', (_name, input) => {
        expect(() => parse(input)).toThrow(
            'home-assistant.error.invalid_conditions',
        );
    });
});
