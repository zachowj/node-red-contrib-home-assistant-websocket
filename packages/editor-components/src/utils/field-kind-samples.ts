// Sample values of each field kind, for the specs of `accepts` and of the
// field form. It sits outside `test-helpers` so the type check covers it.

import type { FieldKind } from './field-kind.js';
import type { FieldSelector } from './field-schema.js';

export interface KindSample {
    selector: FieldSelector;
    /** Stored as they are, with nothing to warn about. */
    accepted: unknown[];
    /** What is given, and what is stored for it. */
    converted?: [given: string, stored: number][];
    /** Accepted as they are: the control shows them, a warning covers them. */
    flagged?: unknown[];
    rejected: unknown[];
    /** Not accepted, yet the control shows them as stored: no warning. */
    shown?: unknown[];
}

const media = {
    media_content_id: 'media-source://radio/1',
    media_content_type: 'music',
};

const options = ['a', 'b'];

/** A picker of one id, and of a list of them. */
const picker = (kind: string, id: string): KindSample[] => [
    { selector: { [kind]: {} }, accepted: [id], rejected: [[id], 1, true] },
    {
        selector: { [kind]: { multiple: true } },
        accepted: [[id]],
        rejected: [id, `${id},${id}`, [1]],
    },
];

export const FIELD_KIND_SAMPLES: Record<FieldKind, KindSample[]> = {
    boolean: [
        {
            selector: { boolean: {} },
            accepted: [true, false],
            rejected: ['on', 'true', 1, 0],
        },
    ],
    number: [
        {
            selector: { number: { min: 0, max: 100 } },
            accepted: [0, 50, 100, 2.5],
            converted: [['50', 50]],
            flagged: [-5, 500],
            rejected: ['', 'Infinity', [5], { a: 1 }],
            shown: ['abc', '050', '50.0', '1e2', ' 5', true],
        },
    ],
    text: [
        {
            selector: { text: {} },
            accepted: ['hello', 'a,b', ''],
            rejected: [5, true, ['a'], { a: 1 }],
        },
    ],
    text_list: [
        {
            selector: { text: { multiple: true } },
            accepted: [['a', 'b']],
            rejected: ['a', 'a,b', [1], { a: 1 }],
        },
        {
            selector: { theme: { multiple: true } },
            accepted: [['dark']],
            rejected: ['dark', [true]],
        },
    ],
    select: [
        {
            selector: { select: { options } },
            accepted: ['a', 'b'],
            rejected: ['', 'z', 1, ['a']],
        },
        {
            selector: { select: { options: [1, 2] } },
            accepted: [1, '2'],
            rejected: [3, '3'],
        },
    ],
    combobox: [
        {
            selector: { select: { options, custom_value: true } },
            accepted: ['a', 'own'],
            rejected: [5, ['a']],
        },
    ],
    entity: picker('entity', 'light.kitchen'),
    date: [
        {
            selector: { date: {} },
            accepted: ['2026-03-04', '2024-02-29', '10000-01-01', ''],
            rejected: [
                'tomorrow',
                '2026-02-31',
                '2026-02-29',
                '2026-13-01',
                '0000-01-01',
                '2026-3-4',
                '2026-03-04 ',
                '2026-03-04 10:30:00',
                20260304,
                ['2026-03-04'],
            ],
        },
    ],
    time: [
        {
            selector: { time: {} },
            accepted: [
                '10:30:00',
                '10:30',
                '23:59:59',
                '10:30:00.5',
                '10:30:00.123',
                '',
            ],
            rejected: [
                '5pm',
                '25:00:00',
                '24:00:00',
                '10:60',
                '1:30',
                '10:30:00.1234',
                '10:30:00Z',
                1030,
                { hours: 10 },
            ],
        },
    ],
    datetime: [
        {
            selector: { datetime: {} },
            accepted: [
                '2026-03-04 10:30:00',
                '2026-03-04T10:30:15',
                '2026-03-04 10:30',
                '',
            ],
            rejected: [
                'tomorrow',
                '2026-02-31 10:00:00',
                '2026-03-04 25:00:00',
                '0000-01-01 00:00:00',
                '10000-01-01 00:00:00',
                '2026-03-04 10:30:00.5',
                '2026-03-04 10:30:00+01:00',
                '2026-03-04',
                0,
                ['2026-03-04 10:30:00'],
            ],
        },
    ],
    duration: [
        {
            selector: { duration: {} },
            accepted: [{ seconds: 90 }, { hours: 1, minutes: 5 }],
            flagged: [{ seconds: -5 }],
            rejected: ['00:05:00', 90, { minutes: '5' }, { weeks: 1 }, []],
        },
        {
            selector: { duration: { enable_day: true, allow_negative: true } },
            accepted: [{ days: 1 }, { minutes: -5 }],
            rejected: ['1'],
        },
    ],
    color: [
        {
            selector: { color_rgb: {} },
            accepted: [[255, 0, 0]],
            rejected: ['#ff0000', '255, 0, 0', [255, 0], [256, 0, 0]],
        },
    ],
    color_temp: [
        {
            selector: {
                color_temp: { unit: 'kelvin', min: 2000, max: 6500 },
            },
            accepted: [2700],
            converted: [['2700', 2700]],
            flagged: [1000, 9000],
            rejected: ['', [2700]],
            shown: ['warm', '2700.0', true],
        },
        // no unit is mired, with the mired keys as its limits
        {
            selector: { color_temp: { min_mireds: 200, max_mireds: 400 } },
            accepted: [200, 300],
            converted: [['300', 300]],
            flagged: [100, 500],
            rejected: [[300]],
            shown: ['300K'],
        },
    ],
    constant: [
        {
            selector: { constant: { value: true, label: 'On' } },
            accepted: [true],
            rejected: [false, 'true', 1],
        },
    ],
    checkboxes: [
        {
            selector: { select: { multiple: true, options } },
            accepted: [['a'], ['a', 'b']],
            rejected: ['a', ['z'], { a: true }],
        },
        {
            selector: {
                select: { multiple: true, custom_value: true, options },
            },
            accepted: [['a', 'own']],
            rejected: ['own', [1]],
        },
    ],
    area: picker('area', 'kitchen'),
    device: picker('device', 'abc123'),
    floor: picker('floor', 'ground'),
    label: picker('label', 'holiday'),
    suggest: [
        {
            selector: { theme: {} },
            accepted: ['dark'],
            rejected: [1, ['dark']],
        },
    ],
    template: [
        {
            selector: { template: {} },
            accepted: ['{{ now() }}', ''],
            rejected: [1, { a: 1 }],
        },
        {
            selector: { text: { multiline: true } },
            accepted: ['one\ntwo'],
            rejected: [['one']],
        },
    ],
    media: [
        {
            selector: { media: {} },
            accepted: [media],
            flagged: [{ media_content_id: 'x' }],
            rejected: ['media-source://radio/1', [media]],
        },
        {
            selector: { media: { multiple: true } },
            accepted: [media, [media, media]],
            rejected: ['media-source://radio/1', ['x']],
        },
    ],
    structured: [
        {
            selector: { object: {} },
            accepted: [{ a: 1 }, [1, 2], 'text', 5, false],
            rejected: [],
        },
        {
            selector: { location: {} },
            accepted: [{ latitude: 1, longitude: 2 }],
            rejected: ['1,2'],
            shown: [[1, 2], [1], 5, false],
        },
    ],
};
