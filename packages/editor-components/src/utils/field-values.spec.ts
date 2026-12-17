import { describe, expect, it } from 'vitest';

import {
    buildDuration,
    durationDays,
    formatDuration,
    formatStructured,
    fromDatetimeLocal,
    hexToRgb,
    normalizeTime,
    parseDuration,
    parseRgbText,
    parseStructured,
    rgbToHex,
    toDatetimeLocal,
} from './field-values.js';

describe('duration', () => {
    it('formats a partial duration as hh:mm:ss', () => {
        expect(formatDuration({ minutes: 5 })).toBe('00:05:00');
        expect(formatDuration({ hours: 100, seconds: 3 })).toBe('100:00:03');
    });
    it('cannot show what is not a duration', () => {
        expect(formatDuration('5')).toBeUndefined();
        expect(formatDuration([1])).toBeUndefined();
        expect(formatDuration({ minutes: 'x' })).toBeUndefined();
        expect(durationDays({ days: -1 })).toBeUndefined();
        expect(durationDays({ minutes: 1 })).toBe(0);
    });
    it('parses hh:mm:ss only', () => {
        expect(parseDuration('01:02:03')).toEqual({
            hours: 1,
            minutes: 2,
            seconds: 3,
        });
        expect(parseDuration('1:60:00')).toBeUndefined();
        expect(parseDuration('5')).toBeUndefined();
    });
    it('adds days only when given', () => {
        expect(buildDuration('00:01:00', undefined)).toEqual({
            hours: 0,
            minutes: 1,
            seconds: 0,
        });
        expect(buildDuration('00:01:00', 2)).toMatchObject({ days: 2 });
        expect(buildDuration('nope', 2)).toBeUndefined();
    });
});

describe('duration milliseconds', () => {
    const ms = { milliseconds: true };
    it('shows and parses .mmm', () => {
        expect(
            formatDuration({ hours: 1, seconds: 2, milliseconds: 5 }, ms),
        ).toBe('01:00:02.005');
        expect(formatDuration({ minutes: 1 }, ms)).toBe('00:01:00.000');
        expect(parseDuration('00:00:01.5', ms)).toEqual({
            hours: 0,
            minutes: 0,
            seconds: 1,
            milliseconds: 500,
        });
        expect(parseDuration('00:00:01.250', ms)?.milliseconds).toBe(250);
    });
    it('ignores milliseconds unless enabled', () => {
        expect(parseDuration('00:00:01.5')).toBeUndefined();
        expect(formatDuration({ seconds: 1, milliseconds: 5 })).toBe(
            '00:00:01',
        );
    });
    it('builds the value with milliseconds', () => {
        expect(buildDuration('00:00:01.5', undefined, ms)).toEqual({
            hours: 0,
            minutes: 0,
            seconds: 1,
            milliseconds: 500,
        });
    });
    it('cannot show milliseconds out of range', () => {
        expect(formatDuration({ milliseconds: 1000 }, ms)).toBeUndefined();
    });
});

describe('negative duration', () => {
    const neg = { negative: true };
    it('shows a leading minus when every part is negative', () => {
        expect(
            formatDuration({ hours: -1, minutes: -2, seconds: -3 }, neg),
        ).toBe('-01:02:03');
        expect(formatDuration({ minutes: -5 }, neg)).toBe('-00:05:00');
    });
    it('cannot show a negative duration unless allowed', () => {
        expect(formatDuration({ minutes: -5 })).toBeUndefined();
    });
    it('cannot show parts of mixed sign', () => {
        expect(formatDuration({ hours: 1, minutes: -5 }, neg)).toBeUndefined();
    });
    it('parses a leading minus into negative parts', () => {
        expect(parseDuration('-01:02:03', neg)).toEqual({
            hours: -1,
            minutes: -2,
            seconds: -3,
        });
        expect(parseDuration('-00:00:00', neg)).toEqual({
            hours: 0,
            minutes: 0,
            seconds: 0,
        });
        expect(parseDuration('-01:00:00')).toBeUndefined();
    });
    it('negates milliseconds too', () => {
        expect(
            parseDuration('-00:00:01.5', {
                negative: true,
                milliseconds: true,
            }),
        ).toEqual({ hours: 0, minutes: 0, seconds: -1, milliseconds: -500 });
        expect(
            formatDuration(
                { seconds: -1, milliseconds: -500 },
                { negative: true, milliseconds: true },
            ),
        ).toBe('-00:00:01.500');
    });
    it('accepts negative days only when allowed', () => {
        expect(durationDays({ days: -1 }, true)).toBe(-1);
        expect(durationDays({ days: -1 })).toBeUndefined();
    });
});

describe('colour', () => {
    it('converts rgb and hex both ways', () => {
        expect(rgbToHex([255, 0, 16])).toBe('#ff0010');
        expect(hexToRgb('#ff0010')).toEqual([255, 0, 16]);
    });
    it('cannot show a value that is not three bytes', () => {
        expect(rgbToHex([1, 2])).toBeUndefined();
        expect(rgbToHex([1, 2, 256])).toBeUndefined();
        expect(rgbToHex('red')).toBeUndefined();
    });
    it('parses r, g, b text', () => {
        expect(parseRgbText('1, 2 ,3')).toEqual([1, 2, 3]);
        expect(parseRgbText('1, 2')).toBeUndefined();
        expect(parseRgbText('1, 2, 300')).toBeUndefined();
    });
});

describe('date and time', () => {
    it('pads seconds', () => {
        expect(normalizeTime('10:30')).toBe('10:30:00');
        expect(normalizeTime('10:30:15')).toBe('10:30:15');
    });
    it('converts datetimes both ways', () => {
        expect(fromDatetimeLocal('2026-01-02T03:04')).toBe(
            '2026-01-02 03:04:00',
        );
        expect(fromDatetimeLocal('')).toBe('');
        expect(toDatetimeLocal('2026-01-02 03:04:05')).toBe(
            '2026-01-02T03:04:05',
        );
        expect(toDatetimeLocal('{{ now() }}')).toBe('');
    });
});

describe('structured values', () => {
    it('parses JSON and YAML to the same value', () => {
        expect(parseStructured('{"a": 1, "b": [1, 2]}')).toEqual({
            ok: true,
            value: { a: 1, b: [1, 2] },
        });
        expect(parseStructured('a: 1\nb:\n  - 1\n  - 2')).toEqual({
            ok: true,
            value: { a: 1, b: [1, 2] },
        });
    });
    it('reads empty text as no value', () => {
        expect(parseStructured('  \n')).toEqual({
            ok: true,
            value: undefined,
        });
    });
    it('rejects broken text', () => {
        expect(parseStructured('{"a": ').ok).toBe(false);
        expect(parseStructured('a: [1').ok).toBe(false);
    });
    it('accepts scalars and null', () => {
        expect(parseStructured('hello')).toEqual({ ok: true, value: 'hello' });
        expect(parseStructured('5')).toEqual({ ok: true, value: 5 });
        expect(parseStructured('null')).toEqual({ ok: true, value: null });
    });
    it('shows a value as YAML that parses back to it', () => {
        const value = { entity_id: ['light.a'], x: { y: [1, true, 'z'] } };
        expect(formatStructured(value)).toBe(
            'entity_id:\n  - light.a\nx:\n  y:\n    - 1\n    - true\n    - z\n',
        );
        expect(parseStructured(formatStructured(value))).toEqual({
            ok: true,
            value,
        });
    });
    it('shows text that failed to parse as it was typed', () => {
        expect(formatStructured('{"a": ')).toBe('{"a": ');
    });
});
