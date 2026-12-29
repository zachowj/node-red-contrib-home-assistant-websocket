import type {
    FieldDef,
    FieldSelector,
    FieldValue,
} from '@ha-websocket/editor-components/field-schema';
import jsonata from 'jsonata';
import { createRequire } from 'module';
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
    field('number', { number: {} }),
    field('date', { date: {} }),
    field('time', { time: {} }),
    field('datetime', { datetime: {} }),
    field('flag', { boolean: {} }),
    field('object', { object: {} }),
    field('list', { text: { multiple: true } }),
    field('media', { media: {} }),
    field('raw', { trigger: {} }),
    field('chat_id', { text: { multiple: true } }),
];

const ACTION = 'telegram_bot.delete_message';

const MESSAGE = {
    payload: 'on',
    level: 4,
    items: ['a', 'b'],
    nothing: null,
    topic: 'kitchen',
};

const convert = (data: string, fields: FieldValue = {}) =>
    convertData(data, {
        schema: [{ label: '', fields: FIELDS }],
        fields,
        action: ACTION,
        jsonata,
    });

/** Node-RED's own, which gives an expression that names `msg` another input. */
const { util } = createRequire(require.resolve('node-red'))('@node-red/util');

const evaluate = (expression: string) =>
    new Promise<unknown>((resolve, reject) => {
        util.evaluateJSONataExpression(
            util.prepareJSONataExpression(expression, null),
            MESSAGE,
            (error: Error | null, result: unknown) =>
                error ? reject(error) : resolve(result),
        );
    });

/** What the node sends, its fields and Data resolved as the runtime does. */
async function sent(fields: FieldValue, data: string) {
    const resolved: Record<string, unknown> = {};
    for (const [name, entry] of Object.entries(fields)) {
        const value =
            entry.type === 'jsonata'
                ? await evaluate(entry.value as string)
                : entry.value;
        if (value !== undefined && value !== null) resolved[name] = value;
    }
    const service = {
        fields: Object.fromEntries(FIELDS.map((f) => [f.name, f])),
    };
    const call = buildActionCall(
        { fields: resolved, data: data ? await evaluate(data) : undefined },
        service,
        ACTION,
    );
    // JSONata's arrays carry flags of its own
    return JSON.parse(JSON.stringify(call.data));
}

/** Converts, and checks that the node sends what it sent before. */
async function converted(data: string, before: FieldValue = {}) {
    const result = convert(data, before);
    if (!result.ok) throw new Error(result.reason);
    expect(await sent(result.fields, result.data)).toEqual(
        await sent(before, data),
    );
    if (result.data) expect(() => jsonata(result.data)).not.toThrow();
    return { fields: result.fields, data: result.data };
}

const value = (value: unknown) => ({ type: 'value', value });
const expression = (value: string) => ({ type: 'jsonata', value });

describe('convertData, JSONata Data', () => {
    it('moves literal values as fixed values', async () => {
        const result = await converted(
            `{"text": "it's", "number": -5, "flag": false,
              "object": {"a": [1, {"b": null}]}, "list": ["x", "y"]}`,
        );

        expect(result).toEqual({
            fields: {
                text: value("it's"),
                number: value(-5),
                flag: value(false),
                object: value({ a: [1, { b: null }] }),
                list: value(['x', 'y']),
            },
            data: '',
        });
    });

    it('leaves a date or time the box cannot show in Data', async () => {
        const result = await converted(
            `{"date": "tomorrow", "time": "5pm",
              "datetime": "2026-02-31 10:00:00", "number": 1}`,
        );

        expect(result).toEqual({
            fields: { number: value(1) },
            data: `{
  "date": "tomorrow",
  "time": "5pm",
  "datetime": "2026-02-31 10:00:00"
}`,
        });
    });

    it('holds a literal for a field without a field kind as an expression', async () => {
        const result = await converted('{"raw": {"a": "b"}}');

        expect(result.fields).toEqual({ raw: expression('{"a":"b"}') });
    });

    it.each([
        ['a message property', 'payload'],
        ['a function call', '$join(items, ",")'],
        ['nested brackets', '{"a": [items[0], {"b": (level + 1) * 2}]}'],
        ['a string holding a comma and a brace', '"a,}" & payload'],
        ['a single-quoted string holding quotes', `'",]' & payload`],
        ['a name in backticks', 'nothing.`a,}b`'],
        ['comments', '/* , } */ level /* ) , */'],
        ['a regular expression', '$replace(payload, /[,:]{1,2}|\'/, "")'],
        ['a regular expression after a word', 'level > 1 and /a,/("a,")'],
        ['a division', 'level / 2 + level / 4'],
        ['a condition', 'level > 1 ? "a" : "b"'],
        ['a range', '[1..level]'],
        ['a lambda', '$map(items, function($i, $n) { $i & $string($n) })'],
    ])('holds %s as its source text', async (_, source) => {
        const result = await converted(`{"object": ${source}, "number": 1}`);

        expect(result).toEqual({
            fields: { object: expression(source), number: value(1) },
            data: '',
        });
    });

    it('leaves the other keys as written, in an expression that parses', async () => {
        const result = await converted(`/* mine */ {
            "text": payload,
            /* kept, too */ "other": $join(items, ",") /* why */,
            'flag': "yes",
            "number": level
        }`);

        expect(result).toEqual({
            fields: {
                text: expression('payload'),
                number: expression('level'),
            },
            data: `/* mine */ {
  /* kept, too */ "other": $join(items, ",") /* why */,
  'flag': "yes"
}`,
        });
    });

    // Node-RED evaluates a text that names `msg` against `{ msg }`, where a
    // bare name gives nothing
    it.each([
        [
            'every expression names it',
            '{"text": msg.topic, "number": msg.level}',
            ['text', 'number'],
            '',
        ],
        [
            'only literals stay',
            '{"text": msg.topic, "number": 1, "other": "a"}',
            ['text', 'number'],
            `{\n  "other": "a"\n}`,
        ],
        [
            'an expression beside it uses a bare name',
            '{"text": msg.topic, "number": 1, "object": payload}',
            ['number'],
            `{\n  "text": msg.topic,\n  "object": payload\n}`,
        ],
        [
            'a string holds the word',
            '{"text": "a msg here", "number": 1, "object": payload}',
            ['number'],
            `{\n  "text": "a msg here",\n  "object": payload\n}`,
        ],
        [
            'a comment inside a pair holds it',
            '{"text": "a" /* not msg */, "number": 1, "object": payload}',
            ['number'],
            `{\n  "text": "a" /* not msg */,\n  "object": payload\n}`,
        ],
        [
            'a comment outside the object holds it',
            '/* no msg */ {"number": 1, "object": payload}',
            ['number'],
            `/* no msg */ {\n  "object": payload\n}`,
        ],
    ])('sends the same call when %s', async (_, data, moved, left) => {
        const result = await converted(data);

        expect(Object.keys(result.fields)).toEqual(moved);
        expect(result.data).toBe(left);
    });

    it.each([
        '{"text": msg.topic, "object": payload}',
        '{"text": "a msg here", "object": payload}',
        '{"text": msg.topic, "number": $sum([1, 2])}',
        '{"media_content_id": "a msg here", "media_content_type": "b", "other": payload}',
    ])('has nothing to move from %s', (data) => {
        expect(convert(data)).toEqual({ ok: false, reason: 'nothing' });
    });

    it('replaces the form value of a key that moves', async () => {
        const result = await converted('{"text": payload}', {
            number: value(1),
        });

        expect(result.fields).toEqual({
            number: value(1),
            text: expression('payload'),
        });
    });

    // the differences the docs describe
    it('sends no null from a field that Data sent', async () => {
        const result = convert('{"text": nothing}');

        expect(result).toMatchObject({ ok: true });
        expect(await sent({}, '{"text": nothing}')).toEqual({ text: null });
        expect(await sent({ text: expression('nothing') }, '')).toEqual({});
    });

    it('moves both media keys, or neither with an expression', async () => {
        const keys = { media_content_id: 'a', media_content_type: 'b' };
        const result = convert(JSON.stringify(keys));

        expect(result).toEqual({
            ok: true,
            fields: { media: value(keys) },
            data: '',
        });
        if (!result.ok) return;
        // Home Assistant takes the object as the two keys
        expect(await sent(result.fields, result.data)).toEqual({
            media: await sent({}, JSON.stringify(keys)),
        });
        expect(
            convert('{"media_content_id": payload, "media_content_type": "b"}'),
        ).toEqual({ ok: false, reason: 'nothing' });
        expect(
            convert('{"media": payload, "media_content_type": "b"}'),
        ).toEqual({ ok: false, reason: 'nothing' });
    });

    it.each([
        ['no key names a field', '{"other": payload}'],
        ['the object is empty', '{}'],
        ['a literal does not fit', '{"flag": "true"}'],
        ['a literal is null', '{"text": null}'],
        // one item from a field is sent as the item itself
        ['the field takes one value', '{"chat_id": items}'],
    ])('has nothing to move when %s', (_, data) => {
        expect(convert(data)).toEqual({ ok: false, reason: 'nothing' });
    });

    it('says a template is what keeps a literal in Data', () => {
        expect(convert('{"text": "{{ payload }}"}')).toEqual({
            ok: false,
            reason: 'template',
        });
    });

    it.each(['{', '{"text": }', '{"text": {{ x }}}'])(
        'says %s does not parse',
        (data) => {
            expect(convert(data)).toEqual({
                ok: false,
                reason: 'parseJsonata',
            });
        },
    );

    it.each([
        'payload',
        '"text"',
        '[{"text": "a"}]',
        '$merge([{"text": "a"}])',
        '{"text": "a"}[]',
        '{"text": "a"}[true]',
        '{"text": "a"}{"b": 1}',
        '{text: "a"}',
        '{"text": "a", payload: 1}',
        '{"text": "a", "text": "b"}',
        'level > 1 ? {"text": "a"} : {}',
        '(1; {"text": "a"})',
    ])('refuses %s, not a plain object literal', (data) => {
        expect(convert(data)).toEqual({ ok: false, reason: 'notObject' });
    });

    it.each([
        '($a := 1; {"text": $a})',
        '{"text": ($a := "x"), "number": 1}',
        '{"number": 1, "other": function() { ($a := 1; $a) }}',
        '{"number": 1, "other": items[($a := 0)]}',
    ])('refuses %s, which assigns a variable', (data) => {
        expect(convert(data)).toEqual({ ok: false, reason: 'assigns' });
    });
});
