import { ComparatorType, TypedInputTypes } from '@ha-websocket/migrations';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    comparatorLabel,
    valueTypeFor,
    valueTypesFor,
} from './state-comparisons.js';

// every translation reads as its key
beforeEach(() => {
    vi.stubGlobal('window', { RED: { _: (id: string) => id } });
});
afterEach(() => {
    vi.unstubAllGlobals();
});

const key = (name: string) =>
    `node-red-contrib-home-assistant-websocket/all:editor-components.${name}`;

const names = (comparator: ComparatorType) =>
    valueTypesFor(comparator).map((type) =>
        typeof type === 'string' ? type : type.value,
    );

describe('state comparisons', () => {
    it('translates the Home Assistant State Boolean', () => {
        const haBoolean = valueTypesFor(ComparatorType.Includes).at(-1);

        expect(haBoolean).toMatchObject({ value: 'habool', hasValue: false });
        expect((haBoolean as { label: string }).label).toBe(
            key('common.haStateBoolean'),
        );
    });

    it('names the comparators it offers, and no others', () => {
        expect(comparatorLabel(ComparatorType.Is)).toBe(
            key('common.comparator.is'),
        );
        expect(comparatorLabel(ComparatorType.IsGreaterThanOrEqual)).toBe('>=');
        expect(comparatorLabel('cont')).toBeUndefined();
    });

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
