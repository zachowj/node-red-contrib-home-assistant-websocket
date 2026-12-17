// Pure conversions between a field's fixed value and what its widget shows.

import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

export interface DurationValue {
    days?: number;
    hours?: number;
    minutes?: number;
    seconds?: number;
    milliseconds?: number;
}

/** What a duration selector allows beyond `hh:mm:ss`. */
export interface DurationOptions {
    /** Shows and takes `.mmm` after the seconds. */
    milliseconds?: boolean;
    /** Takes a leading minus, which makes every part negative. */
    negative?: boolean;
}

const two = (n: number) => String(n).padStart(2, '0');

const isNumber = (n: unknown): n is number =>
    typeof n === 'number' && Number.isFinite(n);

const isCount = (n: unknown): n is number => isNumber(n) && n >= 0;

/** `hh:mm:ss` of a duration, or `undefined` when the value isn't one. */
export function formatDuration(
    value: unknown,
    { milliseconds = false, negative = false }: DurationOptions = {},
): string | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return undefined;
    }
    const {
        hours = 0,
        minutes = 0,
        seconds = 0,
        milliseconds: ms = 0,
    } = value as DurationValue;
    const parts = milliseconds
        ? [hours, minutes, seconds, ms]
        : [hours, minutes, seconds];
    if (!parts.every(isNumber)) return undefined;
    const minus = negative && parts.some((n) => n < 0);
    const abs = minus ? parts.map((n) => -n) : parts;
    if (!abs.every(isCount)) return undefined;
    if (milliseconds && ms !== 0 && Math.abs(ms) > 999) return undefined;
    if (milliseconds && !Number.isInteger(abs[3])) return undefined;
    const [h, m, s, f] = abs;
    const text = `${two(h)}:${two(m)}:${two(s)}`;
    return `${minus ? '-' : ''}${text}${
        milliseconds ? `.${String(f).padStart(3, '0')}` : ''
    }`;
}

/** The days of a duration (0 when it has none), `undefined` when not a count. */
export function durationDays(
    value: unknown,
    negative = false,
): number | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return undefined;
    }
    const days = (value as DurationValue).days ?? 0;
    return (negative ? isNumber(days) : isCount(days)) ? days : undefined;
}

/** Hours, minutes, seconds (and milliseconds) of the text; `undefined` if invalid. */
export function parseDuration(
    text: string,
    { milliseconds = false, negative = false }: DurationOptions = {},
): Omit<DurationValue, 'days'> | undefined {
    const pattern = milliseconds
        ? /^\s*(-?)(\d+):(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\s*$/
        : /^\s*(-?)(\d+):(\d{1,2}):(\d{1,2})\s*$/;
    const match = pattern.exec(text);
    if (!match || (match[1] && !negative)) return undefined;
    const [hours, minutes, seconds] = match.slice(2, 5).map(Number);
    if (minutes > 59 || seconds > 59) return undefined;
    const sign = match[1] ? -1 : 1;
    // `|| 0` keeps -0 out of the value
    const signed = (n: number) => sign * n || 0;
    const parts = {
        hours: signed(hours),
        minutes: signed(minutes),
        seconds: signed(seconds),
    };
    return milliseconds
        ? {
              ...parts,
              milliseconds: signed(Number((match[5] ?? '').padEnd(3, '0'))),
          }
        : parts;
}

/** A duration value from the box's text and the days, or `undefined`. */
export function buildDuration(
    text: string,
    days: number | undefined,
    options?: DurationOptions,
): DurationValue | undefined {
    const parts = parseDuration(text, options);
    if (!parts) return undefined;
    return days === undefined ? parts : { days, ...parts };
}

const isByte = (n: unknown): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 255;

/** `#rrggbb` of an `[r, g, b]` value, or `undefined` when it isn't one. */
export function rgbToHex(value: unknown): string | undefined {
    if (!Array.isArray(value) || value.length !== 3) return undefined;
    if (!value.every(isByte)) return undefined;
    return `#${value.map((n: number) => n.toString(16).padStart(2, '0')).join('')}`;
}

export function hexToRgb(hex: string): [number, number, number] | undefined {
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!match) return undefined;
    return match.slice(1).map((h) => parseInt(h, 16)) as [
        number,
        number,
        number,
    ];
}

/** `r, g, b` text to a value; `undefined` unless three bytes. */
export function parseRgbText(
    text: string,
): [number, number, number] | undefined {
    const parts = text.split(/[\s,]+/).filter(Boolean);
    if (parts.length !== 3 || !parts.every((p) => /^\d+$/.test(p))) {
        return undefined;
    }
    const rgb = parts.map(Number);
    return rgb.every(isByte) ? (rgb as [number, number, number]) : undefined;
}

/** `HH:MM:SS` for a time input's value, which may omit the seconds. */
export function normalizeTime(text: string): string {
    return /^\d{2}:\d{2}$/.test(text) ? `${text}:00` : text;
}

/** A datetime input's value (`T`, maybe no seconds) to Home Assistant's. */
export function fromDatetimeLocal(text: string): string {
    if (!text) return '';
    const [date, time = ''] = text.split('T');
    return `${date} ${normalizeTime(time)}`;
}

/** Home Assistant's `YYYY-MM-DD HH:MM:SS` to a datetime input's value. */
export function toDatetimeLocal(value: unknown): string {
    if (typeof value !== 'string') return '';
    const text = value.replace(' ', 'T');
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(text) ? text : '';
}

export type StructuredResult = { ok: true; value: unknown } | { ok: false };

/**
 * The value a JSON or YAML text stands for (JSON is YAML). Empty text is an
 * empty object. Plain text and `null` are not a structure, so they fail.
 */
export function parseStructured(text: string): StructuredResult {
    if (!text.trim()) return { ok: true, value: {} };
    try {
        const value: unknown = parseYaml(text);
        if (
            value === null ||
            value === undefined ||
            typeof value === 'string'
        ) {
            return { ok: false };
        }
        return { ok: true, value };
    } catch {
        return { ok: false };
    }
}

/**
 * The text a structured value shows as: YAML, or a string (text that did not
 * parse and is kept as typed) unchanged.
 */
export function formatStructured(value: unknown): string {
    if (typeof value === 'string') return value;
    if (value === undefined || value === null) return '';
    return stringifyYaml(value);
}
