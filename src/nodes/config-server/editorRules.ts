import { formatDate } from '../../helpers/date';
import { DateTimeFormatOptions } from '../../types/DateTimeFormatOptions';

/** Each time format shows an example of itself, in the chosen hour cycle. */
export function editorRules({ statusHourCycle }: { statusHourCycle: string }) {
    const minutes: DateTimeFormatOptions = {
        hour: 'numeric',
        minute: 'numeric',
    };
    if (statusHourCycle && statusHourCycle !== 'default') {
        minutes.hourCycle =
            statusHourCycle as DateTimeFormatOptions['hourCycle'];
    }
    const seconds: DateTimeFormatOptions = { ...minutes, second: 'numeric' };
    const milliseconds: DateTimeFormatOptions = {
        ...seconds,
        fractionalSecondDigits: 3,
    };
    const example = (options: DateTimeFormatOptions) => ({
        textContent: formatDate({
            date: new Date(2022, 1, 1, 3, 4, 5, 6),
            options,
        }),
    });

    return {
        'time-format-minutes': example(minutes),
        'time-format-seconds': example(seconds),
        'time-format-milliseconds': example(milliseconds),
    };
}

/**
 * Whether the host is the add-on's, which a config from before the add-on box
 * holds as its base URL.
 */
export const isAddonUrl = (host: string) =>
    ['http://hassio/homeassistant', 'http://supervisor/core'].includes(host);
