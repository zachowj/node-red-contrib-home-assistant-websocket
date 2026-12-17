// Pure conversions between a field's fixed value and what its widget shows.

export interface DurationValue {
    days?: number;
    hours?: number;
    minutes?: number;
    seconds?: number;
}

const two = (n: number) => String(n).padStart(2, '0');

const isCount = (n: unknown): n is number =>
    typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** `hh:mm:ss` of a duration, or `undefined` when the value isn't one. */
export function formatDuration(value: unknown): string | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return undefined;
    }
    const { hours = 0, minutes = 0, seconds = 0 } = value as DurationValue;
    if (![hours, minutes, seconds].every(isCount)) return undefined;
    return `${two(hours)}:${two(minutes)}:${two(seconds)}`;
}

/** The days of a duration (0 when it has none), `undefined` when not a count. */
export function durationDays(value: unknown): number | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return undefined;
    }
    const days = (value as DurationValue).days ?? 0;
    return isCount(days) ? days : undefined;
}

/** Hours, minutes and seconds of `hh:mm:ss` text; `undefined` when invalid. */
export function parseDuration(
    text: string,
): Required<Omit<DurationValue, 'days'>> | undefined {
    const match = /^\s*(\d+):(\d{1,2}):(\d{1,2})\s*$/.exec(text);
    if (!match) return undefined;
    const [hours, minutes, seconds] = match.slice(1).map(Number);
    if (minutes > 59 || seconds > 59) return undefined;
    return { hours, minutes, seconds };
}

/** A duration value from the box's text and the days, or `undefined`. */
export function buildDuration(
    text: string,
    days: number | undefined,
): DurationValue | undefined {
    const parts = parseDuration(text);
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
