import jsonata from 'jsonata';
import {
    afterAll,
    afterEach,
    beforeAll,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import { mockRedTranslate } from '../test-helpers/red-i18n.js';
import { fieldRange } from './field-kind.js';
import {
    dataSets,
    expressionIsValid,
    fieldProblems,
} from './field-problems.js';
import type { FieldSection } from './field-schema.js';

const schema = (...fields: FieldSection['fields']): FieldSection[] => [
    { label: '', fields },
];

beforeAll(() => {
    vi.stubGlobal('window', { jsonata });
});

afterAll(() => {
    vi.unstubAllGlobals();
});

describe('expressionIsValid', () => {
    it.each([
        '$contains(payload, /\\(/)',
        "payload /* don't */",
        '$a[0].b & "x)"',
        "{'a': [1, (2)]}",
        '"a\\"b"',
        '',
        '   ',
    ])('accepts %j', (expression) => {
        expect(expressionIsValid(expression)).toBe(true);
    });

    it.each(['foo(', 'a]', '[(])', '"abc', '(payload]', '$a +'])(
        'rejects %j',
        (expression) => {
            expect(expressionIsValid(expression)).toBe(false);
        },
    );

    it('does not report errors when no parser is available', () => {
        const w = window as unknown as { jsonata?: typeof jsonata };
        const saved = w.jsonata;
        delete w.jsonata;
        try {
            expect(() => expressionIsValid('$a +')).not.toThrow();
            expect(expressionIsValid('$a +')).toBe(true);
        } finally {
            w.jsonata = saved;
        }
    });

    it('does not report errors when window is unavailable', () => {
        vi.unstubAllGlobals();
        try {
            expect(() => expressionIsValid('$a +')).not.toThrow();
            expect(expressionIsValid('$a +')).toBe(true);
        } finally {
            vi.stubGlobal('window', { jsonata });
        }
    });
});

describe('dataSets', () => {
    const media = { name: 'media', selector: { media: {} } };

    it('is true when a key of the data is the field name', () => {
        expect(dataSets(['a'], { name: 'a' })).toBe(true);
        expect(dataSets(['a'], { name: 'b' })).toBe(false);
        expect(dataSets([], media)).toBe(false);
    });

    it.each(['media_content_id', 'media_content_type'])(
        'counts %s for the `media` media field only',
        (key) => {
            // the server merges the keys into `media` only
            expect(dataSets([key], media)).toBe(true);
            expect(dataSets([key], { ...media, name: 'image' })).toBe(false);
            expect(
                dataSets([key], { name: 'media', selector: { text: {} } }),
            ).toBe(false);
        },
    );
});

describe('fieldProblems', () => {
    it('flags structured text that did not parse, and no object', () => {
        const field = { name: 'o', label: 'O', selector: { location: {} } };
        const problem = (value: unknown) =>
            fieldProblems(schema(field), { o: { type: 'value', value } });
        expect(problem('{"a": ')).toMatchObject([{ name: 'o', kind: 'value' }]);
        expect(problem({ a: 1 })).toEqual([]);
        expect(problem([1])).toEqual([]);
        expect(problem({})).toEqual([]);
    });

    it('accepts a string for an object field', () => {
        const field = { name: 'o', label: 'O', selector: { object: {} } };
        expect(
            fieldProblems(schema(field), {
                o: { type: 'value', value: 'Play' },
            }),
        ).toEqual([]);
    });

    const required = { name: 'r', label: 'R', required: true };

    it('hints a required field with no value', () => {
        expect(fieldProblems(schema(required), {})).toMatchObject([
            { name: 'r', kind: 'required' },
        ]);
        expect(
            fieldProblems(schema(required), {
                r: { type: 'value', value: '' },
            }),
        ).toMatchObject([{ kind: 'required' }]);
    });

    it('covers a required media field with media_content_id in data', () => {
        const media = { ...required, name: 'media', selector: { media: {} } };
        const dataKeys = ['media_content_id', 'media_content_type'];
        expect(fieldProblems(schema(media), {}, { dataKeys })).toEqual([]);
        expect(fieldProblems(schema(media), {})).toMatchObject([
            { name: 'media', kind: 'required' },
        ]);
        // the server merges the keys into `media` only
        expect(
            fieldProblems(
                schema({ ...media, name: 'image' }),
                {},
                { dataKeys },
            ),
        ).toMatchObject([{ name: 'image', kind: 'required' }]);
        // only a media selector is covered this way
        expect(fieldProblems(schema(required), {}, { dataKeys })).toMatchObject(
            [{ kind: 'required' }],
        );
    });

    it('hints a required media field that holds no content ID', () => {
        const media = { ...required, name: 'media', selector: { media: {} } };
        const value = (v: unknown) => ({ media: { type: 'value', value: v } });
        expect(fieldProblems(schema(media), value({}))).toMatchObject([
            { kind: 'required' },
        ]);
        expect(
            fieldProblems(schema(media), value({ media_content_type: 'x' })),
        ).toMatchObject([{ kind: 'required' }]);
        expect(
            fieldProblems(schema(media), value({ media_content_id: 'a' })),
        ).toMatchObject([{ kind: 'value' }]);
        expect(
            fieldProblems(
                schema(media),
                value({ media_content_id: 'a', media_content_type: 'x' }),
            ),
        ).toEqual([]);
    });

    describe('a fixed media value', () => {
        const media = { name: 'media', label: 'M', selector: { media: {} } };
        const problems = (
            value: unknown,
            field: FieldSection['fields'][number] = media,
            data?: string[],
        ) =>
            fieldProblems(
                schema(field),
                { [field.name]: { type: 'value', value } },
                { dataKeys: data },
            ).map((p) => p.message);
        const ID = 'fieldForm.problem.mediaId';
        const TYPE = 'fieldForm.problem.mediaType';

        it('is flagged when ticked with no value at all', () => {
            expect(problems(undefined)).toEqual([ID]);
        });

        it('is flagged without its content ID or type', () => {
            expect(problems({})).toEqual([ID]);
            expect(problems({ media_content_type: 'x' })).toEqual([ID]);
            expect(problems({ media_content_id: 'a' })).toEqual([TYPE]);
        });

        it('needs no type where the field takes the ID alone', () => {
            const optional = { ...media, mediaTypeOptional: true };
            expect(problems({ media_content_id: 'a' }, optional)).toEqual([]);
            expect(problems({}, optional)).toEqual([ID]);
        });

        it('is completed by the keys of the data, for `media` only', () => {
            const data = ['media_content_type'];
            const value = { media_content_id: 'a' };
            expect(problems(value, media, data)).toEqual([]);
            expect(problems(value, { ...media, name: 'image' }, data)).toEqual([
                TYPE,
            ]);
            expect(problems({}, media, ['media'])).toEqual([]);
        });

        it('is left alone when the form cannot edit it', () => {
            const required = { ...media, required: true };
            expect(problems([{ media_content_id: 'a' }], required)).toEqual([]);
            expect(problems('media-source://x', required)).toEqual([]);
        });
    });

    describe('a list of media values', () => {
        const files = {
            name: 'attachments',
            label: 'A',
            selector: { media: { multiple: true } },
        };
        const problems = (
            value: unknown,
            field: FieldSection['fields'][number] = files,
            data?: string[],
        ) =>
            fieldProblems(
                schema(field),
                { [field.name]: { type: 'value', value } },
                { dataKeys: data },
            ).map((p) => p.message);
        const ID = 'fieldForm.problem.mediaId';
        const TYPE = 'fieldForm.problem.mediaType';
        const REQUIRED = 'fieldForm.problem.required';
        const whole = { media_content_id: 'a', media_content_type: 'x' };

        it('has one warning when any row lacks a part', () => {
            expect(problems([whole, whole])).toEqual([]);
            expect(problems([whole, {}, {}])).toEqual([ID]);
            expect(problems([whole, { media_content_id: 'b' }])).toEqual([
                TYPE,
            ]);
            expect(problems({ media_content_id: 'b' })).toEqual([TYPE]);
        });

        it('needs no type where the field takes the ID alone', () => {
            const optional = { ...files, mediaTypeOptional: true };
            expect(problems([{ media_content_id: 'a' }], optional)).toEqual([]);
            expect(problems([whole, {}], optional)).toEqual([ID]);
        });

        it('is silenced by a key of the field name in data', () => {
            expect(problems([{}], files, ['attachments'])).toEqual([]);
        });

        it('is required only while it has no rows', () => {
            const required = { ...files, required: true };
            expect(problems([], required)).toEqual([REQUIRED]);
            expect(problems([], required, ['attachments'])).toEqual([]);
            expect(problems([{}], required)).toEqual([ID]);
            expect(problems([], files)).toEqual([]);
        });

        it('is left alone when the list cannot edit it', () => {
            const required = { ...files, required: true };
            expect(problems(['media-source://x'], required)).toEqual([]);
            expect(problems('media-source://x', required)).toEqual([]);
        });
    });

    it('counts false and 0 as values', () => {
        expect(
            fieldProblems(schema(required), {
                r: { type: 'value', value: false },
            }),
        ).toEqual([]);
        expect(
            fieldProblems(schema(required), { r: { type: 'value', value: 0 } }),
        ).toEqual([]);
    });

    it('is covered when data holds the key', () => {
        expect(
            fieldProblems(schema(required), {}, { dataKeys: ['r'] }),
        ).toEqual([]);
        expect(
            fieldProblems(schema(required), {}, { dataKeys: ['x'] }),
        ).toHaveLength(1);
    });

    it('does not report hidden unincluded required fields', () => {
        expect(
            fieldProblems(schema(required), {}, { hidden: new Set(['r']) }),
        ).toEqual([]);
        expect(
            fieldProblems(
                schema(required),
                { r: { type: 'msg', value: 'x' } },
                { hidden: new Set(['r']) },
            ),
        ).toEqual([]);
    });

    it('does not report optional fields that are not included', () => {
        expect(
            fieldProblems(
                schema({ name: 'o', label: 'O', selector: { text: {} } }),
                {},
            ),
        ).toEqual([]);
    });

    it('accepts valid JSONata expressions with regex and comments', () => {
        for (const value of [
            '$contains(payload, /\\(/)',
            "payload /* don't */",
            '   ',
        ]) {
            expect(
                fieldProblems(schema(required), {
                    r: { type: 'jsonata', value },
                }),
            ).toEqual([]);
        }
    });

    it('flags invalid JSONata as an expression problem', () => {
        for (const value of ['foo(', '(payload]', '$a +']) {
            const problems = fieldProblems(schema(required), {
                r: { type: 'jsonata', value },
            });
            expect(problems).toMatchObject([{ name: 'r', kind: 'expression' }]);
        }
    });

    it('reports an empty required JSONata field as required', () => {
        expect(
            fieldProblems(schema(required), {
                r: { type: 'jsonata', value: '' },
            }),
        ).toMatchObject([{ name: 'r', kind: 'required' }]);
    });

    it('shows no expression error when no parser is available', () => {
        const w = window as unknown as { jsonata?: typeof jsonata };
        const saved = w.jsonata;
        delete w.jsonata;
        try {
            expect(
                fieldProblems(schema(required), {
                    r: { type: 'jsonata', value: '$a +' },
                }),
            ).toEqual([]);
        } finally {
            w.jsonata = saved;
        }
    });

    it('warns of a negative duration unless the selector allows it', () => {
        const value = { d: { type: 'value', value: { minutes: -5 } } };
        const plain = { name: 'd', label: 'D', selector: { duration: {} } };
        const allowed = {
            name: 'd',
            label: 'D',
            selector: { duration: { allow_negative: true } },
        };
        expect(fieldProblems(schema(plain), value)).toMatchObject([
            { name: 'd', kind: 'value' },
        ]);
        expect(fieldProblems(schema(allowed), value)).toEqual([]);
        expect(
            fieldProblems(schema(plain), {
                d: { type: 'value', value: { minutes: 5 } },
            }),
        ).toEqual([]);
    });

    it('warns of a fixed number outside the range and an unknown option', () => {
        const n = {
            name: 'n',
            label: 'N',
            selector: { number: { min: 1, max: 5 } },
        };
        const s = {
            name: 's',
            label: 'S',
            selector: { select: { options: ['a', 'b'] } },
        };
        const problems = fieldProblems(schema(n, s), {
            n: { type: 'value', value: 9 },
            s: { type: 'value', value: 'z' },
        });
        expect(problems.map((p) => [p.name, p.kind])).toEqual([
            ['n', 'value'],
            ['s', 'value'],
        ]);
        expect(
            fieldProblems(schema(n, s), {
                n: { type: 'value', value: 3 },
                s: { type: 'value', value: 'a' },
            }),
        ).toEqual([]);
    });

    const messages = (selector: object, value: unknown, extra = {}) =>
        fieldProblems(schema({ name: 'f', label: 'F', selector, ...extra }), {
            f: { type: 'value', value },
        }).map((p) => p.message);
    const UNSHOWN = 'fieldForm.problem.value';

    it.each([
        ['a duration', { duration: {} }, '00:05:00'],
        ['a boolean', { boolean: {} }, 'on'],
        ['a date', { date: {} }, 'tomorrow'],
    ])('warns of a stored value %s field cannot show', (_, selector, value) => {
        expect(messages(selector, value)).toEqual([UNSHOWN]);
        expect(messages(selector, value, { required: true })).toEqual([
            `${UNSHOWN}Required`,
        ]);
    });

    it.each(['number', 'color_temp'])(
        'does not warn of a string, which a %s box shows',
        (kind) => {
            for (const value of ['50', '50.0', '050', '1e2', 'abc']) {
                expect(messages({ [kind]: {} }, value)).toEqual([]);
            }
        },
    );

    it.each(['number', 'color_temp'])(
        'checks a numeric string against the range of a %s field',
        (kind) => {
            const selector = { [kind]: { min: 200, max: 400 } };
            for (const value of ['199', '401.0', '1e3', '050']) {
                expect(messages(selector, value)).toEqual([
                    'fieldForm.problem.range',
                ]);
            }
            expect(messages(selector, '3e2')).toEqual([]);
            // not numbers, though `Number` reads a blank one as zero
            expect(messages(selector, ' ')).toEqual([]);
            expect(messages(selector, 'abc')).toEqual([]);
        },
    );

    it.each(['location', 'target', 'file'])(
        'does not warn of a value the JSON box of a %s field shows',
        (kind) => {
            for (const value of [5, [1], false]) {
                expect(messages({ [kind]: {} }, value)).toEqual([]);
            }
        },
    );

    it.each([
        ['a boolean', { boolean: {} }],
        ['a media', { media: { multiple: true } }],
    ])('says nothing more of an empty value of %s field', (_, selector) => {
        for (const value of [undefined, null, '', []]) {
            expect(messages(selector, value)).toEqual([]);
            expect(messages(selector, value, { required: true })).toEqual([
                'fieldForm.problem.required',
            ]);
        }
    });

    it.each([
        ['in kelvin', { unit: 'kelvin', min: 2000, max: 6500 }, 1999, 6501],
        ['in mired', { unit: 'mired', min: 200, max: 400 }, 199, 401],
        ['by the mired keys', { min_mireds: 153, max_mireds: 500 }, 152, 501],
    ])(
        'warns of a colour temperature outside its limits %s',
        (_, config, below, above) => {
            const field = {
                name: 'c',
                label: 'C',
                selector: { color_temp: config },
            };
            const kinds = (value: number) =>
                fieldProblems(schema(field), {
                    c: { type: 'value', value },
                }).map((p) => p.kind);
            const { min, max } = fieldRange(field.selector);
            expect(kinds(below)).toEqual(['value']);
            expect(kinds(above)).toEqual(['value']);
            expect(kinds(min!)).toEqual([]);
            expect(kinds(max!)).toEqual([]);
        },
    );

    it('checks only the limits a colour temperature has', () => {
        const kinds = (config: object, value: number) =>
            fieldProblems(
                schema({
                    name: 'c',
                    label: 'C',
                    selector: { color_temp: config },
                }),
                { c: { type: 'value', value } },
            ).map((p) => p.kind);
        expect(kinds({ min: 2000, unit: 'kelvin' }, 1)).toEqual(['value']);
        expect(kinds({ min: 2000, unit: 'kelvin' }, 99999)).toEqual([]);
        expect(kinds({ max_mireds: 500 }, 1)).toEqual([]);
        expect(kinds({ max_mireds: 500 }, 501)).toEqual(['value']);
        expect(kinds({ unit: 'kelvin' }, 1)).toEqual([]);
        expect(kinds({ unit: 'kelvin', max_mireds: 500 }, 3000)).toEqual([]);
    });
});

describe('the warning of a value a field cannot show', () => {
    afterEach(() => vi.unstubAllGlobals());

    const message = (selector: object, value: unknown, extra = {}) => {
        vi.stubGlobal('window', { RED: { _: mockRedTranslate } });
        return fieldProblems(
            schema({ name: 'f', label: 'F', selector, ...extra }),
            { f: { type: 'value', value } },
        )[0].message;
    };

    it('says what is sent, and how to replace or drop it', () => {
        expect(message({ duration: {} }, '00:05:00')).toBe(
            'Sends "00:05:00", which this field can\'t show. Change the field to replace it, or untick it to stop sending it.',
        );
    });

    it('offers no untick for a field without a checkbox', () => {
        expect(message({ boolean: {} }, 'on', { required: true })).toBe(
            'Sends "on", which this field can\'t show. Change the field to replace it.',
        );
    });

    it('cuts a long value short', () => {
        expect(message({ date: {} }, 'x'.repeat(100))).toContain(
            `Sends "${'x'.repeat(59)}…, which`,
        );
    });
});

describe('the warning of text in a field that takes a list', () => {
    afterEach(() => vi.unstubAllGlobals());

    const message = (required: boolean) => {
        vi.stubGlobal('window', { RED: { _: mockRedTranslate } });
        const selector = { text: { multiple: true } };
        return fieldProblems(
            schema({ name: 'f', label: 'F', selector, required }),
            { f: { type: 'value', value: 'Alex,Sam' } },
        )[0].message;
    };

    it('says it is sent as text, not as a list', () => {
        expect(message(false)).toBe(
            'Sends "Alex,Sam" as text, not as a list. Change the field to replace it, or untick it to stop sending it.',
        );
        expect(message(true)).toBe(
            'Sends "Alex,Sam" as text, not as a list. Change the field to replace it.',
        );
    });
});

describe('the warning of a value of the wrong type, or one out of reach', () => {
    afterEach(() => vi.unstubAllGlobals());

    const message = (selector: object, value: unknown, required = false) => {
        vi.stubGlobal('window', { RED: { _: mockRedTranslate } });
        return fieldProblems(
            schema({ name: 'f', label: 'F', selector, required }),
            { f: { type: 'value', value } },
        )[0].message;
    };
    const CHANGE =
        'Change the field to replace it, or untick it to stop sending it.';

    it.each([
        [{ text: {} }, 5, 'Sends 5 as a number, not as text.'],
        [{ template: {} }, true, 'Sends true as a boolean, not as text.'],
        [
            { select: { options: ['5'] } },
            5,
            'Sends 5 as a number, not as text.',
        ],
        [{ color_rgb: {} }, 'red', 'Sends "red", which is not an RGB colour.'],
    ])('says what is wrong with %j holding %j', (selector, value, says) => {
        expect(message(selector, value)).toBe(`${says} ${CHANGE}`);
        expect(message(selector, value, true)).toBe(
            `${says} Change the field to replace it.`,
        );
    });

    it.each([
        [{ constant: { value: true } }, false],
        [{ select: { multiple: true, options: ['a'] } }, ['gone']],
        [{ select: { multiple: true, options: ['a'] } }, 'a,b'],
    ])(
        'offers another source where %j cannot replace %j itself',
        (selector, value) => {
            const says = `Sends ${JSON.stringify(value)}, which this field can't show.`;
            expect(message(selector, value)).toBe(
                `${says} Untick it to stop sending it, or choose another source to replace it.`,
            );
            expect(message(selector, value, true)).toBe(
                `${says} Choose another source to replace it.`,
            );
        },
    );
});
