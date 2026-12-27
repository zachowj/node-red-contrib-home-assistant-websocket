import {
    comparisonToCondition,
    ifStateToConditions,
} from '@ha-websocket/migrations/common/conditions/ifStateToConditions';
import { describe, expect, it } from 'vitest';

const check = {
    value: '5',
    valueType: 'str',
    operator: 'is',
    stateType: 'str',
};
const root = (...conditions: unknown[]) => ({
    condition: 'and',
    conditions,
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

describe('If State converter', function () {
    it.each([
        ['is', 'is'],
        ['is_not', 'is_not'],
        ['lt', 'lt'],
        ['lte', 'lte'],
        ['gt', 'gt'],
        ['gte', 'gte'],
        ['cont', 'contains'],
        ['starts_with', 'starts_with'],
        ['less_than', 'lt'],
        ['greater_than', 'gt'],
        ['<', 'lt'],
        ['<=', 'lte'],
        ['>', 'gt'],
        ['>=', 'gte'],
    ])('should convert the %s operator to %s', function (operator, expected) {
        expect(ifStateToConditions({ ...check, operator })).toStrictEqual(
            root(leaf(expected, [{ value: '5', valueType: 'str' }])),
        );
    });

    it.each([
        ['includes', 'in'],
        ['does_not_include', 'not_in'],
    ])(
        'should split a typed list of the %s operator',
        function (operator, expected) {
            for (const valueType of ['str', 'num', 'bool']) {
                expect(
                    ifStateToConditions({
                        ...check,
                        value: '1, 2 ,3',
                        valueType,
                        operator,
                    }),
                ).toStrictEqual(
                    root(
                        leaf(
                            expected,
                            ['1', '2', '3'].map((value) => ({
                                value,
                                valueType,
                            })),
                        ),
                    ),
                );
            }
        },
    );

    it.each(['msg', 'flow', 'global', 'entity', 'jsonata'])(
        'should use a list looked up from %s whole',
        function (valueType) {
            expect(
                ifStateToConditions({
                    ...check,
                    value: 'a,b',
                    valueType,
                    operator: 'includes',
                }),
            ).toStrictEqual(root(leaf('in', [{ value: 'a,b', valueType }])));
        },
    );

    it('should convert the jsonata operator to a jsonata condition', function () {
        expect(
            ifStateToConditions({
                value: '$entity().state = "on"',
                valueType: 'jsonata',
                operator: 'jsonata',
                stateType: 'num',
            }),
        ).toStrictEqual(
            root({
                condition: 'jsonata',
                expression: '$entity().state = "on"',
            }),
        );
    });

    it.each([
        'str',
        'num',
        'bool',
        'msg',
        'flow',
        'global',
        'entity',
        'jsonata',
    ])('should keep the %s value type', function (valueType) {
        expect(ifStateToConditions({ ...check, valueType })).toStrictEqual(
            root(leaf('is', [{ value: '5', valueType }])),
        );
    });

    it('should convert a regex value to the regex operator', function () {
        expect(
            ifStateToConditions({ ...check, value: '^o', valueType: 're' }),
        ).toStrictEqual(
            root(leaf('regex', [{ value: '^o', valueType: 'str' }])),
        );
    });

    it('should negate a regex value with a not group', function () {
        expect(
            ifStateToConditions({
                ...check,
                value: '^o',
                valueType: 're',
                operator: 'is_not',
            }),
        ).toStrictEqual(
            root({
                condition: 'not',
                conditions: [
                    leaf('regex', [{ value: '^o', valueType: 'str' }]),
                ],
            }),
        );
    });

    it.each([
        ['is', 'is_true'],
        ['includes', 'is_true'],
        ['is_not', 'is_false'],
        ['does_not_include', 'is_false'],
    ])(
        'should convert a Home Assistant boolean with %s to %s',
        function (operator, expected) {
            expect(
                ifStateToConditions({
                    value: '',
                    valueType: 'habool',
                    operator,
                    stateType: 'habool',
                }),
            ).toStrictEqual(root(leaf(expected, [], 'ha_boolean')));
        },
    );

    it.each([
        ['str', undefined],
        ['num', 'number'],
        ['bool', 'boolean'],
        ['habool', 'ha_boolean'],
        [undefined, undefined],
    ])(
        'should convert the %s state type to the cast %s',
        function (stateType, cast) {
            expect(ifStateToConditions({ ...check, stateType })).toStrictEqual(
                root(leaf('is', [{ value: '5', valueType: 'str' }], cast)),
            );
        },
    );

    it.each(['', undefined])(
        'should have no conditions without a value (%s)',
        function (value) {
            expect(ifStateToConditions({ ...check, value })).toStrictEqual(
                root(),
            );
        },
    );
});

describe('comparisonToCondition', function () {
    const comparison = {
        property: 'attributes.brightness',
        operator: 'is',
        value: '',
        valueType: 'str',
    };
    const leafOn = (operator: string, values: unknown[]) => ({
        condition: 'trigger_entity',
        state: 'new',
        property: 'attributes.brightness',
        operator,
        values,
    });

    it('should test the given property', function () {
        expect(
            comparisonToCondition({ ...comparison, operator: '>', value: '5' }),
        ).toStrictEqual(leafOn('gt', [{ value: '5', valueType: 'str' }]));
    });

    it('should keep a blank value as a comparison', function () {
        expect(comparisonToCondition(comparison)).toStrictEqual(
            leafOn('is', [{ value: '', valueType: 'str' }]),
        );
    });

    it('should add the cast it is given', function () {
        expect(
            comparisonToCondition({ ...comparison, cast: 'number' }),
        ).toStrictEqual({
            ...leafOn('is', [{ value: '', valueType: 'str' }]),
            cast: 'number',
        });
    });
});
