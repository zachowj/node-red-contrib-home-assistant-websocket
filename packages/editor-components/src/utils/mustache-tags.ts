/**
 * Whether a value has a Mustache tag of either delimiter style. JSON with one
 * is only JSON once the server has rendered it.
 */
export function hasMustacheTags(value: string): boolean {
    return /{{|<%/.test(value);
}
