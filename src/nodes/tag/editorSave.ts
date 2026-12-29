import { isNonBlank } from '../../helpers/utils';

/** A list as it is stored: no blanks or repeats. */
export function savedList(values: string[]): string[] {
    return Array.from(new Set(values.filter(isNonBlank)));
}
