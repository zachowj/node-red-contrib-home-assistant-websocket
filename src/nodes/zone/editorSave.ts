/** The ids as they are stored: no whitespace, blanks or repeats. */
export function savedIds(values: string[]): string[] {
    const ids = values.map((value) => String(value).replace(/\s/g, ''));
    return Array.from(new Set(ids.filter(Boolean)));
}
