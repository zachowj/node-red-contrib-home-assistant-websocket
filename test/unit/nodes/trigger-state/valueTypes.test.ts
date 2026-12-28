import { describe, expect, it, vi } from 'vitest';

import { ComparatorType, TypedInputTypes } from '../../../../src/const';
import {
    valueTypeFor,
    valueTypesFor,
} from '../../../../src/nodes/trigger-state/editor/options';

// the module translates its labels as it loads
vi.hoisted(() => {
    Object.assign(globalThis, { RED: { _: (id: string) => id } });
});

const names = (comparator: ComparatorType) =>
    valueTypesFor(comparator).map((type) =>
        typeof type === 'string' ? type : type.value,
    );

describe('trigger-state value types', () => {
    it.each([ComparatorType.Is, ComparatorType.IsNot])(
        'offers no habool with %s',
        (comparator) => {
            expect(names(comparator)).toEqual([
                'str',
                'num',
                'bool',
                're',
                'jsonata',
                'entity',
                'prevEntity',
            ]);
        },
    );

    it.each([
        ComparatorType.IsLessThan,
        ComparatorType.IsLessThanOrEqual,
        ComparatorType.IsGreaterThan,
        ComparatorType.IsGreaterThanOrEqual,
        '<' as ComparatorType,
        '>=' as ComparatorType,
    ])('offers numbers and expressions with %s', (comparator) => {
        expect(names(comparator)).toEqual([
            'num',
            'jsonata',
            'entity',
            'prevEntity',
        ]);
    });

    it.each([ComparatorType.Includes, ComparatorType.DoesNotInclude])(
        'offers lists with %s',
        (comparator) => {
            expect(names(comparator)).toEqual([
                'str',
                'num',
                'jsonata',
                'entity',
                'prevEntity',
                'habool',
            ]);
        },
    );

    it('keeps a type the comparator allows', () => {
        expect(
            valueTypeFor(ComparatorType.Includes, TypedInputTypes.JSONata),
        ).toBe('jsonata');
    });

    it.each([
        [ComparatorType.Is, 'habool', 'str'],
        [ComparatorType.Includes, 'bool', 'str'],
        [ComparatorType.IsGreaterThan, 'str', 'num'],
    ])(
        'falls back to the default of %s from %s',
        (comparator, type, fallback) => {
            expect(valueTypeFor(comparator, type as TypedInputTypes)).toBe(
                fallback,
            );
        },
    );
});
