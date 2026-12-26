import type { FieldSection } from '@ha-websocket/editor-components/field-schema';
import { describe, expect, it } from 'vitest';

import {
    hasExistingValues,
    parseActionCall,
} from '../../../src/nodes/action/editor/import-action';

const schema: FieldSection[] = [
    {
        label: '',
        fields: [
            {
                name: 'brightness_pct',
                label: 'Brightness',
                selector: { number: {} },
            },
            { name: 'rgb_color', label: 'Colour', selector: { color_rgb: {} } },
            { name: 'flash', label: 'Flash', selector: { boolean: {} } },
            { name: 'extra', label: 'Extra', selector: { object: {} } },
            { name: 'novel', label: 'Novel', selector: { something_new: {} } },
        ],
    },
    {
        label: 'Advanced',
        fields: [
            { name: 'transition', label: 'T', selector: { number: {} } },
            { name: 'effect', label: 'E', selector: { text: {} } },
        ],
    },
];
const known = (action: string) =>
    action === 'light.turn_on' ? schema : undefined;

const ok = (
    text: string,
    schemaFor = known,
    options?: Parameters<typeof parseActionCall>[2],
) => {
    const result = parseActionCall(text, schemaFor, options);
    if (!result.ok) throw new Error(`rejected: ${result.error}`);
    return result.call;
};
const rejected = (text: string) => {
    const result = parseActionCall(text, known);
    if (result.ok) throw new Error('accepted');
    return result.error;
};

describe('parseActionCall', () => {
    it('reads a YAML step with action, target and matching data', () => {
        const call = ok(`
action: light.turn_on
target:
  entity_id: light.kitchen
  area_id: [hall, garage]
data:
  brightness_pct: 80
  flash: true
  rgb_color: [255, 0, 0]
`);
        expect(call.action).toBe('light.turn_on');
        expect(call.targets).toEqual({
            entity: ['light.kitchen'],
            area: ['hall', 'garage'],
            device: [],
            floor: [],
            label: [],
        });
        expect(call.fields).toEqual({
            brightness_pct: { type: 'value', value: 80 },
            flash: { type: 'value', value: true },
            rgb_color: { type: 'value', value: [255, 0, 0] },
        });
        expect(call.data).toEqual({});
        expect(call.summary).toEqual({
            targets: ['entity_id', 'area_id'],
            fields: ['brightness_pct', 'flash', 'rgb_color'],
            data: [],
            moved: [],
            skipped: [],
            jsonata: false,
        });
    });

    it('reads JSON and the older service key', () => {
        const call = ok(
            '{"service": "light.turn_on", "data": {"flash": false}}',
        );
        expect(call.action).toBe('light.turn_on');
        expect(call.fields.flash).toEqual({ type: 'value', value: false });
    });

    it('accepts a list of exactly one step', () => {
        expect(ok('- action: light.turn_on').action).toBe('light.turn_on');
        expect(ok('[{"action": "light.turn_on"}]').action).toBe(
            'light.turn_on',
        );
    });

    it('rejects anything but one step with a reason', () => {
        expect(rejected('')).toBe('empty');
        expect(rejected('   \n ')).toBe('empty');
        expect(rejected('a: [')).toBe('invalid');
        expect(rejected('just text')).toBe('not_a_step');
        expect(rejected('42')).toBe('not_a_step');
        expect(rejected('- action: a.b\n- action: c.d')).toBe('not_one_step');
        expect(rejected('[]')).toBe('not_one_step');
        expect(rejected('- 5')).toBe('not_a_step');
        expect(rejected('data:\n  a: 1')).toBe('no_action');
        expect(rejected('action: 5')).toBe('no_action');
        expect(rejected('action: ""')).toBe('no_action');
    });

    it('treats a top-level entity_id as a target and lists it as moved', () => {
        const call = ok(`
action: light.turn_on
entity_id: light.a, light.b
target:
  entity_id: light.c
`);
        expect(call.targets.entity).toEqual(['light.c', 'light.a', 'light.b']);
        expect(call.summary.moved).toEqual(['entity_id']);
    });

    it('sends unmatched and templated data keys to data', () => {
        const call = ok(`
action: light.turn_on
data:
  brightness_pct: "{{ states('input_number.b') }}"
  effect: "{% if x %}a{% endif %}"
  rgb_color: ["{{ r }}", 0, 0]
  unknown: 1
  transition: 2
`);
        expect(call.fields).toEqual({
            transition: { type: 'value', value: 2 },
        });
        expect(call.data).toEqual({
            brightness_pct: "{{ states('input_number.b') }}",
            effect: '{% if x %}a{% endif %}',
            rgb_color: ['{{ r }}', 0, 0],
            unknown: 1,
        });
        expect(call.summary.data).toEqual([
            'brightness_pct',
            'effect',
            'rgb_color',
            'unknown',
        ]);
    });

    it('imports an object-like field as a fixed value', () => {
        const call = ok('action: light.turn_on\ndata:\n  extra: {a: 1}');
        expect(call.fields.extra).toEqual({ type: 'value', value: { a: 1 } });
    });

    it('keeps a matching field without a fixed-value widget as JSONata', () => {
        const call = ok('action: light.turn_on\ndata:\n  novel: {a: 1}');
        expect(call.fields.novel).toEqual({
            type: 'jsonata',
            value: '{"a":1}',
        });
    });

    it('sends all of data to data when the action has no schema', () => {
        const call = ok(
            'action: vendor.custom\ndata:\n  brightness_pct: 80\n',
            () => undefined,
        );
        expect(call.fields).toEqual({});
        expect(call.data).toEqual({ brightness_pct: 80 });
    });

    it('lists other step keys as skipped and imports nothing from them', () => {
        const call = ok(`
alias: Turn on
enabled: true
continue_on_error: true
response_variable: out
metadata: {}
action: light.turn_on
`);
        expect(call.summary.skipped).toEqual([
            'alias',
            'enabled',
            'continue_on_error',
            'response_variable',
            'metadata',
        ]);
        expect(call.data).toEqual({});
    });

    it('moves target values that are not fixed ids to data', () => {
        const call = ok(`
action: light.turn_on
target:
  entity_id: all
  area_id: "{{ area }}"
  device_id: d1
  other: x
`);
        expect(call.targets.device).toEqual(['d1']);
        expect(call.targets.entity).toEqual([]);
        expect(call.data).toEqual({ entity_id: 'all', area_id: '{{ area }}' });
        expect(call.summary.data).toEqual([
            'target.entity_id',
            'target.area_id',
        ]);
        expect(call.summary.skipped).toEqual(['target.other']);
    });

    it('keeps JSONata data and adds the matched fields as fields', () => {
        const call = ok(
            `
action: light.turn_on
target:
  area_id: "{{ area }}"
data:
  transition: 2
  unknown: 1
`,
            known,
            { jsonata: true },
        );
        expect(call.summary.jsonata).toBe(true);
        expect(call.fields).toEqual({
            transition: { type: 'value', value: 2 },
        });
        expect(call.summary.data).toEqual([]);
        expect(call.summary.skipped).toEqual(['target.area_id', 'unknown']);
    });

    it('keeps JSONata data even when the step has no data keys', () => {
        const call = ok(
            'action: light.turn_on\ndata:\n  transition: 2\n',
            known,
            { jsonata: true },
        );
        expect(call.summary.jsonata).toBe(true);
        expect(call.summary.data).toEqual([]);
        expect(call.summary.skipped).toEqual([]);
    });

    it('does not mutate keys such as __proto__', () => {
        const call = ok('{"action":"a.b","data":{"__proto__":{"x":1}}}');
        expect(Object.keys(call.data)).toEqual(['__proto__']);
        expect(({} as Record<string, unknown>).x).toBeUndefined();
    });
});

describe('parseActionCall values a field cannot show', () => {
    const field = (name: string, selector: Record<string, unknown>) => ({
        name,
        label: name,
        selector,
    });
    const kinds: FieldSection[] = [
        {
            label: '',
            fields: [
                field('flash', { boolean: {} }),
                field('duration', { duration: {} }),
                field('brightness', { number: {} }),
                field('date', { date: {} }),
                field('time', { time: {} }),
                field('at', { datetime: {} }),
                field('mode', { select: { options: ['a', 'b'] } }),
                field('message', { text: {} }),
                field('tags', { text: { multiple: true } }),
                field('media', { media: {} }),
                field('novel', { something_new: {} }),
                field('chat_id', { text: { multiple: true } }),
            ],
        },
    ];
    const read = (
        data: Record<string, unknown>,
        jsonata = false,
        action = 'test.run',
    ) =>
        ok(JSON.stringify({ action, data }), () => kinds, {
            jsonata,
        });

    const unshowable: [string, unknown][] = [
        ['flash', 'on'],
        ['duration', '00:05:00'],
        ['brightness', null],
        ['date', 'tomorrow'],
        ['time', '5pm'],
        ['at', 'tomorrow 5pm'],
        ['mode', 'c'],
        ['message', 5],
        ['tags', 'a,b'],
        ['media', 'media-source://x'],
        ['media', ['media-source://x']],
    ];

    it.each(unshowable)('leaves %s: %j in data', (key, value) => {
        const call = read({ [key]: value });
        expect(call.fields).toEqual({});
        expect(call.data).toEqual({ [key]: value });
        expect(call.summary.fields).toEqual([]);
        expect(call.summary.data).toEqual([key]);
    });

    it('turns a number written as a string into the number', () => {
        const call = read({ brightness: '50' });
        expect(call.fields).toEqual({
            brightness: { type: 'value', value: 50 },
        });
        expect(call.data).toEqual({});
        expect(call.summary.fields).toEqual(['brightness']);
    });

    it('leaves null for a field without a field kind in data', () => {
        const call = read({ novel: null });
        expect(call.fields).toEqual({});
        expect(call.data).toEqual({ novel: null });
    });

    it('leaves a one-item list in data where the action takes one value', () => {
        const call = read(
            { chat_id: ['1'] },
            false,
            'telegram_bot.delete_message',
        );
        expect(call.fields).toEqual({});
        expect(call.data).toEqual({ chat_id: ['1'] });
    });

    it.each(unshowable.filter(([, value]) => value !== null))(
        'makes %s: %j a JSONata field value beside JSONata data',
        (key, value) => {
            const call = read({ [key]: value }, true);
            expect(call.fields).toEqual({
                [key]: { type: 'jsonata', value: JSON.stringify(value) },
            });
            expect(call.summary.fields).toEqual([key]);
            expect(call.summary.skipped).toEqual([]);
        },
    );

    it('lists null, templated and unmatched keys as not imported beside JSONata data', () => {
        const call = read(
            { flash: null, novel: null, message: '{{ m }}', other: 1 },
            true,
        );
        expect(call.fields).toEqual({});
        expect(call.summary.fields).toEqual([]);
        expect(call.summary.data).toEqual([]);
        expect(call.summary.skipped).toEqual([
            'flash',
            'novel',
            'message',
            'other',
        ]);
    });
});

describe('hasExistingValues', () => {
    const empty = {
        action: '',
        targets: { entity: [], area: [] },
        fields: {},
        data: '',
    };
    it('is false for a blank node', () => {
        expect(hasExistingValues(empty)).toBe(false);
        expect(hasExistingValues({ ...empty, data: '  ' })).toBe(false);
    });
    it.each([
        { action: 'a.b' },
        { targets: { entity: ['light.a'], area: [] } },
        { fields: { a: { type: 'value', value: 1 } } },
        { data: '{"a":1}' },
    ])('is true when %o is set', (patch) => {
        expect(hasExistingValues({ ...empty, ...patch })).toBe(true);
    });
});
