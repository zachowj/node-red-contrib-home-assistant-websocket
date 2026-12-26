// Pure conversions between a field's fixed value and what its widget shows.

export interface DurationValue {
    days?: number;
    hours?: number;
    minutes?: number;
    seconds?: number;
    milliseconds?: number;
}

/** The units of a duration, largest first. */
export type DurationUnit =
    'days' | 'hours' | 'minutes' | 'seconds' | 'milliseconds';

export const DURATION_UNITS: readonly DurationUnit[] = [
    'days',
    'hours',
    'minutes',
    'seconds',
    'milliseconds',
];

/** The unit a duration starts in. */
export const DEFAULT_DURATION_UNIT: DurationUnit = 'seconds';

const isNumber = (n: unknown): n is number =>
    typeof n === 'number' && Number.isFinite(n);

const isCount = (n: unknown): n is number => isNumber(n) && n >= 0;

const isDuration = (value: unknown): value is DurationValue =>
    !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * The one unit a duration is stored in, with its amount: `{ minutes: 90 }` is
 * `minutes` and 90. An empty object is no amount yet (`amount` is
 * `undefined`). `undefined` when the value has several units, a unit that
 * isn't one, or isn't a number: the box can't show it as one amount.
 */
export function durationAmount(
    value: unknown,
    negative = false,
): { unit?: DurationUnit; amount?: number } | undefined {
    if (!isDuration(value)) return undefined;
    const keys = Object.keys(value);
    if (keys.length === 0) return {};
    if (keys.length > 1) return undefined;
    const unit = keys[0] as DurationUnit;
    if (!DURATION_UNITS.includes(unit)) return undefined;
    const amount = value[unit];
    return (negative ? isNumber(amount) : isCount(amount))
        ? { unit, amount }
        : undefined;
}

const SHORT: Record<DurationUnit, string> = {
    days: 'd',
    hours: 'h',
    minutes: 'm',
    seconds: 's',
    milliseconds: 'ms',
};

/** A duration as `1h 5m 30s` (zero parts left out), `undefined` if not one. */
export function compactDuration(value: unknown): string | undefined {
    if (!isDuration(value)) return undefined;
    const parts: string[] = [];
    for (const unit of DURATION_UNITS) {
        const amount = value[unit];
        if (amount === undefined) continue;
        if (!isNumber(amount)) return undefined;
        if (amount !== 0) parts.push(`${amount}${SHORT[unit]}`);
    }
    return parts.length ? parts.join(' ') : '0s';
}

/** The duration for one amount of one unit. */
export function buildDuration(
    unit: DurationUnit,
    amount: number,
): DurationValue {
    return { [unit]: amount };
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

/** A day of the calendar, written as a date input takes it. */
export function isDateText(text: string): boolean {
    const parts = /^(\d{4,})-(\d{2})-(\d{2})$/.exec(text);
    if (!parts) return false;
    const [year, month, day] = parts.slice(1).map(Number);
    // `Date` rolls an impossible day over, and ends where Chromium and WebKit
    // end their date inputs
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    return (
        year > 0 &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

/** A time of day a time input shows: `HH:MM`, maybe seconds and a fraction. */
export function isTimeText(text: string): boolean {
    return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?$/.test(text);
}

/** A date and time the datetime box shows: four-digit year, no fraction. */
export function isDatetimeText(text: string): boolean {
    const [date, time = ''] = toDatetimeLocal(text).split('T');
    return isDateText(date) && isTimeText(time);
}

export type StructuredResult = { ok: true; value: unknown } | { ok: false };

/**
 * The value a JSON text stands for. Empty text is no value (`undefined`);
 * numbers, `true`, `false` and `null` stand for themselves. Text that is not
 * valid JSON fails.
 */
export function parseStructured(text: string): StructuredResult {
    if (!text.trim()) return { ok: true, value: undefined };
    try {
        return { ok: true, value: JSON.parse(text) as unknown };
    } catch {
        return { ok: false };
    }
}

/**
 * The text a structured value shows as: compact JSON, or a string (text that
 * did not parse and is kept as typed) unchanged.
 */
export function formatStructured(value: unknown): string {
    if (typeof value === 'string') return value;
    if (value === undefined) return '';
    return JSON.stringify(value);
}

/** The `str` and `json` types of a structured field that may hold a string. */
export type StructuredType = 'str' | 'json';

/** The value of `str` text: the text itself, `undefined` when empty. */
export function strValue(text: string): string | undefined {
    return text === '' ? undefined : text;
}

/**
 * The value `text` stands for after the user switches from `json` to `str`: a
 * JSON string is unquoted, any other text stays as typed.
 */
export function jsonTextToStr(text: string): string | undefined {
    const parsed = parseStructured(text);
    return parsed.ok && typeof parsed.value === 'string'
        ? parsed.value
        : strValue(text);
}

/**
 * The text a string shows as in `json`, after the user switches from `str`: it
 * is always quoted, so `123` stays the string it was.
 */
export function strToJsonText(text: string): string {
    return text === '' ? '' : JSON.stringify(text);
}
