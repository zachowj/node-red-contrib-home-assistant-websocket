import { describe, expect, it } from 'vitest';

import {
    accepts,
    type FieldKind,
    fieldKind,
    fieldRange,
    startingValue,
    valueProblem,
} from './field-kind.js';
import { FIELD_KIND_SAMPLES } from './field-kind-samples.js';
import { fieldProblems } from './field-problems.js';
import type { FieldDef, FieldSelector } from './field-schema.js';
import { isEmpty } from './selectors.js';

const field = (
    selector: FieldSelector,
    extra: Partial<FieldDef> = {},
): FieldDef => ({ name: 'f', label: 'F', selector, ...extra });

describe('fieldKind', () => {
    it('names the kind of a selector, if it has one', () => {
        expect(fieldKind({ color_rgb: null })).toBe('color');
        expect(fieldKind({ some_new: {} })).toBeUndefined();
    });
});

describe('startingValue', () => {
    it('starts a colour temperature at its minimum, in its unit', () => {
        const start = (config: object) =>
            startingValue(field({ color_temp: config }));
        expect(start({ unit: 'mired', min_mireds: 200 })).toBe(200);
        expect(start({ unit: 'kelvin', min_mireds: 200 })).toBe(2000);
        // no unit is mired, as in Home Assistant
        expect(start({ min_mireds: 200 })).toBe(200);
        expect(start({})).toBe(153);
        expect(start({ unit: 'kelvin' })).toBe(2000);
    });
});

describe('fieldRange', () => {
    const range = (selector: FieldSelector) => fieldRange(selector);

    it('is the limits of a number', () => {
        expect(range({ number: { min: 1, max: 9 } })).toEqual({
            min: 1,
            max: 9,
        });
    });

    it('reads the mired keys of a colour temperature', () => {
        const mireds = { min_mireds: 153, max_mireds: 500 };
        const bounds = { min: 153, max: 500 };
        expect(range({ color_temp: { unit: 'mired', ...mireds } })).toEqual(
            bounds,
        );
        expect(range({ color_temp: mireds })).toEqual(bounds);
        expect(
            range({ color_temp: { unit: 'mired', min: 200, ...mireds } }),
        ).toEqual({ min: 200, max: 500 });
    });

    it('ignores the mired keys of a colour temperature in kelvin', () => {
        expect(
            range({
                color_temp: { unit: 'kelvin', min_mireds: 153, max: 6500 },
            }),
        ).toEqual({ min: undefined, max: 6500 });
    });

    it('is empty for a kind with no limits', () => {
        expect(range({ text: {} })).toEqual({});
        expect(range({ some_new: {} })).toEqual({});
    });
});

describe('valueProblem', () => {
    const problem = (
        selector: FieldSelector,
        value: unknown,
        dataKeys: string[] = [],
        extra: Partial<FieldDef> = {},
    ) => valueProblem(field(selector, extra), value, dataKeys);

    it('names what is wrong with a value of its kind', () => {
        expect(problem({ number: { max: 9 } }, 10)).toBe('range');
        expect(problem({ duration: {} }, { seconds: -1 })).toBe('negative');
        expect(problem({ object: null }, 'x')).toBeUndefined();
        expect(problem({ location: {} }, 'x')).toBe('structured');
        expect(problem({ select: { options: ['a'] } }, 'b')).toBe('option');
        expect(problem({ media: {} }, {})).toBe('mediaId');
        expect(problem({ media: {} }, { media_content_id: 'a' })).toBe(
            'mediaType',
        );
        expect(
            problem({ media: { multiple: true } }, [
                { media_content_id: 'a', media_content_type: 'b' },
                {},
            ]),
        ).toBe('mediaId');
    });

    it('checks a colour temperature against its range', () => {
        const selector = { color_temp: { min: 2000, max: 6500 } };
        expect(problem(selector, 1)).toBe('range');
        expect(problem(selector, 3000)).toBeUndefined();
    });

    it('finds nothing wrong in a field without a kind', () => {
        expect(problem({ some_new: {} }, 'x')).toBeUndefined();
    });
});

describe('accepts', () => {
    const rows = Object.entries(FIELD_KIND_SAMPLES).flatMap(([kind, samples]) =>
        samples.map((sample) => ({
            kind: kind as FieldKind,
            ...sample,
            name: `${kind} ${JSON.stringify(sample.selector)}`,
        })),
    );

    /** The problems the form finds, `required` apart. */
    const wrong = (of: FieldDef, value: unknown) =>
        fieldProblems([{ label: '', fields: [of] }], {
            f: { type: 'value', value },
        }).filter((p) => p.kind !== 'required');

    describe.each(rows)('$name', (row) => {
        const of = field(row.selector, { required: true });
        const stored = (value: unknown) => accepts(of, value);

        it('takes what the field can show, as it is', () => {
            expect(fieldKind(row.selector)).toBe(row.kind);
            expect(row.accepted.map(stored)).toEqual(row.accepted);
            expect(row.accepted.flatMap((v) => wrong(of, v))).toEqual([]);
        });

        it('turns a numeric string into its number', () => {
            const converted = row.converted ?? [];
            const numbers = converted.map(([, number]) => number);
            expect(converted.map(([given]) => stored(given))).toEqual(numbers);
            expect(numbers.flatMap((v) => wrong(of, v))).toEqual([]);
        });

        it('takes what the field warns about itself', () => {
            const flagged = row.flagged ?? [];
            expect(flagged.map(stored)).toEqual(flagged);
            expect(flagged.filter((v) => !wrong(of, v).length)).toEqual([]);
        });

        it('takes nothing else', () => {
            const shown = row.shown ?? [];
            const rejected = [...row.rejected, ...shown, null, undefined];
            expect(rejected.filter((v) => stored(v) !== undefined)).toEqual([]);
        });

        it('has one warning on a stored value it does not take', () => {
            const kinds = row.rejected
                .filter((v) => !isEmpty(v))
                .map((v) => wrong(of, v).map((p) => p.kind));
            // the form shows such a media value read-only, and says so itself
            const expected = row.kind === 'media' ? [] : ['value'];
            expect(kinds).toEqual(kinds.map(() => expected));
        });

        it('has no warning on a stored value the control shows', () => {
            expect((row.shown ?? []).flatMap((v) => wrong(of, v))).toEqual([]);
        });

        it('takes its own starting value, with nothing wrong', () => {
            const value = startingValue(of);
            expect(stored(value)).toEqual(value);
            expect(wrong(of, value)).toEqual([]);
        });
    });

    it('takes any value but null for a field without a kind', () => {
        const of = field({ some_new: {} });
        const values = ['x', 5, false, [1], { a: 1 }];
        expect(values.map((v) => accepts(of, v))).toEqual(values);
        expect(accepts(of, null)).toBeUndefined();
    });

    it('takes a string for a list only when the field says so', () => {
        const of = field({ entity: { multiple: true } });
        expect(accepts(of, 'a.b')).toBeUndefined();
        expect(accepts({ ...of, stringOrList: true }, 'a.b')).toBe('a.b');
    });
});
