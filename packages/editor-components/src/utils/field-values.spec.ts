import { describe, expect, it } from 'vitest';

import {
    buildDuration,
    durationDays,
    formatDuration,
    fromDatetimeLocal,
    hexToRgb,
    normalizeTime,
    parseDuration,
    parseRgbText,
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
