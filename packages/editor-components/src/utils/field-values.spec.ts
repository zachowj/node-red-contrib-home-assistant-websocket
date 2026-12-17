import { describe, expect, it } from 'vitest';

import {
    buildDuration,
    compactDuration,
    durationAmount,
    formatStructured,
    fromDatetimeLocal,
    hexToRgb,
    normalizeTime,
    parseRgbText,
    parseStructured,
    rgbToHex,
    toDatetimeLocal,
} from './field-values.js';

describe('duration', () => {
    it('reads a one-unit value as an amount and its unit', () => {
        expect(durationAmount({ minutes: 90 })).toEqual({
            unit: 'minutes',
            amount: 90,
        });
        expect(durationAmount({})).toEqual({});
    });
    it('cannot show several units, odd units or odd amounts', () => {
        expect(durationAmount({ hours: 1, minutes: 5 })).toBeUndefined();
        expect(durationAmount({ weeks: 1 })).toBeUndefined();
        expect(durationAmount({ minutes: 'x' })).toBeUndefined();
        expect(durationAmount('5')).toBeUndefined();
        expect(durationAmount([1])).toBeUndefined();
    });
    it('takes a negative amount only when allowed', () => {
        expect(durationAmount({ seconds: -5 })).toBeUndefined();
        expect(durationAmount({ seconds: -5 }, true)).toEqual({
            unit: 'seconds',
            amount: -5,
        });
    });
    it('writes a compact text, leaving zero parts out', () => {
        expect(compactDuration({ hours: 1, minutes: 5, seconds: 30 })).toBe(
            '1h 5m 30s',
        );
        expect(compactDuration({ hours: 0, minutes: 5, seconds: 0 })).toBe(
            '5m',
        );
        expect(compactDuration({ days: 2, milliseconds: 250 })).toBe(
            '2d 250ms',
        );
        expect(compactDuration({ seconds: 0 })).toBe('0s');
        expect(compactDuration('5')).toBeUndefined();
        expect(compactDuration({ minutes: 'x' })).toBeUndefined();
    });
    it('builds a one-unit value', () => {
        expect(buildDuration('hours', 2)).toEqual({ hours: 2 });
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
    it('parses JSON', () => {
        expect(parseStructured('{"a": 1, "b": [1, 2]}')).toEqual({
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
    it('rejects broken text, and YAML', () => {
        expect(parseStructured('{"a": ').ok).toBe(false);
        expect(parseStructured('a: 1\nb: 2').ok).toBe(false);
    });
    it('accepts JSON scalars and null', () => {
        expect(parseStructured('5')).toEqual({ ok: true, value: 5 });
        expect(parseStructured('true')).toEqual({ ok: true, value: true });
        expect(parseStructured('null')).toEqual({ ok: true, value: null });
        expect(parseStructured('hello').ok).toBe(false);
    });
    it('shows a value as compact JSON that parses back to it', () => {
        const value = { entity_id: ['light.a'], x: { y: [1, true, 'z'] } };
        expect(formatStructured(value)).toBe(
            '{"entity_id":["light.a"],"x":{"y":[1,true,"z"]}}',
        );
        expect(parseStructured(formatStructured(value))).toEqual({
            ok: true,
            value,
        });
        expect(formatStructured(null)).toBe('null');
        expect(formatStructured(undefined)).toBe('');
    });
    it('shows text that failed to parse as it was typed', () => {
        expect(formatStructured('{"a": ')).toBe('{"a": ');
    });
});
