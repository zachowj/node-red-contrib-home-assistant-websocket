import type {
    FieldDef,
    FieldSelector,
    FieldValue,
} from '@ha-websocket/editor-components/field-schema';
import { describe, expect, it } from 'vitest';

import { buildActionCall } from '../../../src/nodes/action/buildActionCall';
import { convertData } from '../../../src/nodes/action/editor/convert-data';

const field = (name: string, selector?: FieldSelector): FieldDef => ({
    name,
    label: name,
    selector,
});

const FIELDS: FieldDef[] = [
    field('text', { text: {} }),
    field('entity', { entity: {} }),
    field('entities', { entity: { multiple: true } }),
    field('list', { text: { multiple: true } }),
    field('number', { number: {} }),
    field('date', { date: {} }),
    field('time', { time: {} }),
    field('datetime', { datetime: {} }),
    field('color_temp', { color_temp: {} }),
    field('flag', { boolean: {} }),
    field('select', { select: { options: ['low', 'high'] } }),
    field('combo', { select: { options: ['low'], custom_value: true } }),
    field('checks', { select: { options: ['a', 'b'], multiple: true } }),
    field('object', { object: {} }),
    field('target', { target: {} }),
    field('location', { location: {} }),
    field('file', { file: {} }),
    field('media', { media: {} }),
    field('duration', { duration: {} }),
    field('color', { color_rgb: {} }),
    field('raw', { trigger: {} }),
    field('constant', { constant: { value: 'on' } }),
    field('chat_id', { text: { multiple: true } }),
];

const ACTION = 'telegram_bot.delete_message';

interface Options {
    fields?: FieldValue;
    altTags?: boolean;
    schema?: FieldDef[];
}

const convert = (data: unknown, options: Options = {}) =>
    convertData(typeof data === 'string' ? data : JSON.stringify(data), {
        schema: [{ label: '', fields: options.schema ?? FIELDS }],
        fields: options.fields ?? {},
        action: ACTION,
        altTags: options.altTags,
    });

/** What the node sends, its fields resolved as the runtime does. */
function sent(fields: FieldValue, data: string) {
    const resolved = Object.fromEntries(
        Object.entries(fields).map(([name, entry]) => [
            name,
            entry.type === 'jsonata'
                ? JSON.parse(entry.value as string)
                : entry.value,
        ]),
    );
    const service = {
        fields: Object.fromEntries(FIELDS.map((f) => [f.name, f])),
    };
    return buildActionCall(
        { fields: resolved, data: data ? JSON.parse(data) : undefined },
        service,
        ACTION,
    ).data;
}

const value = (value: unknown) => ({ type: 'value', value });

describe('convertData', () => {
    it.each([
        ['a string into a text field', 'text', 'hi', value('hi')],
        ['an empty string into a text field', 'text', '', value('')],
        [
            'a string into an entity field',
            'entity',
            'light.a',
            value('light.a'),
        ],
        ['a number string into a number field', 'number', '50', value(50)],
        [
            'a number string into a colour temperature',
            'color_temp',
            '300',
            value(300),
        ],
        ['a number into a number field', 'number', 1.5, value(1.5)],
        ['a date', 'date', '2026-03-04', value('2026-03-04')],
        ['a time without seconds', 'time', '10:30', value('10:30')],
        [
            'a date and time',
            'datetime',
            '2026-03-04 10:30:00',
            value('2026-03-04 10:30:00'),
        ],
        ['an empty date', 'date', '', value('')],
        ['true into a boolean field', 'flag', true, value(true)],
        ['false into a boolean field', 'flag', false, value(false)],
        ['an option into a select', 'select', 'high', value('high')],
        ['any string into a custom select', 'combo', 'mid', value('mid')],
        ['a plain string into an object field', 'object', 'on', value('on')],
        ['an object into an object field', 'object', { a: 1 }, value({ a: 1 })],
        [
            'an object into a target field',
            'target',
            { area_id: 'a' },
            value({ area_id: 'a' }),
        ],
        [
            'a media object',
            'media',
            { media_content_id: 'x' },
            value({ media_content_id: 'x' }),
        ],
        ['a duration', 'duration', { minutes: 5 }, value({ minutes: 5 })],
        ['the constant', 'constant', 'on', value('on')],
        ['a colour', 'color', [1, 2, 3], value([1, 2, 3])],
        [
            'a list into a multiple field',
            'entities',
            ['light.a'],
            value(['light.a']),
        ],
        ['ticked options', 'checks', ['b'], value(['b'])],
        [
            'a two-item list into a quirk field',
            'chat_id',
            ['1', '2'],
            value(['1', '2']),
        ],
        [
            'a value without a field kind',
            'raw',
            { a: 'b' },
            { type: 'jsonata', value: '{"a":"b"}' },
        ],
    ])('moves %s', (_, name, input, entry) => {
        const result = convert({ [name]: input });

        expect(result).toEqual({
            ok: true,
            fields: { [name]: entry },
            data: '',
        });
        if (!result.ok) return;
        // a number string is the one value that changes, without loss
        const expected =
            typeof entry.value === 'number' ? Number(input) : input;
        expect(sent(result.fields, result.data)).toEqual({ [name]: expected });
        expect(sent({}, JSON.stringify({ [name]: input }))).toEqual({
            [name]: input,
        });
    });

    it.each([
        ['true as a string', 'flag', 'true'],
        ['false as a string', 'flag', 'false'],
        ['a number for a boolean', 'flag', 1],
        ['a word for a number', 'number', 'abc'],
        ['a number string that would lose text', 'number', '50.0'],
        ['an empty string for a number', 'number', ''],
        ['an infinite number string', 'number', 'Infinity'],
        ['a boolean for a number', 'number', true],
        ['a string that is no option', 'select', 'mid'],
        ['a number for a text field', 'text', 5],
        ['a string for a target', 'target', 'x'],
        ['a string for a location', 'location', 'x'],
        ['a string for a file', 'file', 'x'],
        ['a string for media', 'media', 'x'],
        ['a list for a single media field', 'media', [{}]],
        ['a string for a duration', 'duration', '00:05:00'],
        ['a string for a colour', 'color', 'red'],
        ['a string for a multiple entity field', 'entities', 'a.b,a.c'],
        ['a string for a list field', 'list', 'a'],
        ['numbers for a list of text', 'list', [1]],
        ['an unknown option among ticked ones', 'checks', ['c']],
        ['another string than the constant', 'constant', 'off'],
        ['a word for a date', 'date', 'tomorrow'],
        ['an impossible date', 'date', '2026-02-31'],
        ['a clock word for a time', 'time', '5pm'],
        ['an impossible time', 'time', '25:00:00'],
        ['a date without a time for a date and time', 'datetime', '2026-03-04'],
        ['null', 'text', null],
        ['null for an object field', 'object', null],
        ['a one-item list for a single-value quirk', 'chat_id', ['1']],
        ['a key that is no field', 'other', 1],
        ['a target key', 'entity_id', 'light.a'],
    ])('leaves %s in Data', (_, name, input) => {
        expect(convert({ [name]: input })).toEqual({
            ok: false,
            reason: 'nothing',
        });
    });

    it.each([
        ['a template', 'text', '{{ payload }}'],
        ['a block template', 'text', '{% if x %}{% endif %}'],
        ['a template inside an object', 'object', { a: '{{ x }}' }],
    ])('says %s is what keeps it in Data', (_, name, input) => {
        expect(convert({ [name]: input })).toEqual({
            ok: false,
            reason: 'template',
        });
    });

    it('does not blame a template for a key that is no field', () => {
        expect(convert({ other: '{{ x }}' })).toEqual({
            ok: false,
            reason: 'nothing',
        });
    });

    it('leaves an alternative template only with alternative tags on', () => {
        expect(convert({ text: '<% x %>' }, { altTags: true })).toMatchObject({
            ok: false,
        });
        expect(convert({ text: '<% x %>' })).toMatchObject({ ok: true });
    });

    it('keeps the keys that stay, and replaces the form value of one that moves', () => {
        const fields = {
            number: { type: 'msg', value: 'level' },
            text: value('kept'),
        };
        const data = '{"number":"5","other":1,"select":"mid"}';

        const result = convert(data, { fields });

        expect(result).toEqual({
            ok: true,
            fields: { number: value(5), text: value('kept') },
            data: '{\n  "other": 1,\n  "select": "mid"\n}',
        });
        // the form's own value is not touched, so Cancel has it
        expect(fields.number).toEqual({ type: 'msg', value: 'level' });
    });

    it.each(['{"a": {{ x }}}', '{', 'payload'])(
        'says %s does not parse',
        (data) => {
            expect(convert(data)).toEqual({ ok: false, reason: 'parse' });
        },
    );

    it.each(['[1]', '"text"', 'null', '{}'])(
        'has nothing to move in %s',
        (data) => {
            expect(convert(data)).toEqual({ ok: false, reason: 'nothing' });
        },
    );

    it('has nothing to move without the fields of the action', () => {
        expect(
            convertData('{"text":"a"}', {
                schema: undefined,
                fields: {},
                action: '',
            }),
        ).toEqual({ ok: false, reason: 'nothing' });
    });

    describe('media keys', () => {
        const both = {
            media_content_id: 'song',
            media_content_type: 'music',
        };

        it('moves both from Data into the media field', () => {
            expect(convert({ ...both, text: 'a' })).toEqual({
                ok: true,
                fields: { text: value('a'), media: value(both) },
                data: '',
            });
        });

        it.each(['media_content_id', 'media_content_type'] as const)(
            'completes %s with the other from the field',
            (key) => {
                const media = value({ ...both, metadata: { a: 1 } });
                const data = { [key]: 'new' };

                const result = convert(data, { fields: { media } });

                expect(result).toEqual({
                    ok: true,
                    fields: { media: value({ ...both, [key]: 'new' }) },
                    data: '',
                });
                if (!result.ok) return;
                // Home Assistant takes the object as the two keys
                expect(sent(result.fields, result.data)).toEqual({
                    media: sent({ media }, JSON.stringify(data)),
                });
            },
        );

        it.each<[string, Record<string, unknown>, FieldValue]>([
            ['one key alone', { media_content_id: 'song' }, {}],
            [
                'one key beside an expression',
                { media_content_id: 'song' },
                { media: { type: 'jsonata', value: '{}' } },
            ],
            [
                'a template and its partner',
                { ...both, media_content_id: '{{ x }}' },
                {},
            ],
            ['a key that is not text', { ...both, media_content_id: 5 }, {}],
            ['both forms at once', { ...both, media: { ...both } }, {}],
        ])('leaves %s in Data', (_, data, fields) => {
            expect(convert(data, { fields })).toEqual({
                ok: false,
                reason: 'nothing',
            });
        });

        it('leaves them for a list of media', () => {
            const schema = [field('media', { media: { multiple: true } })];
            expect(convert(both, { schema })).toEqual({
                ok: false,
                reason: 'nothing',
            });
        });

        it('leaves them when the action has no media field', () => {
            expect(
                convert(both, { schema: [field('text', { text: {} })] }),
            ).toEqual({
                ok: false,
                reason: 'nothing',
            });
        });
    });
});
