/**
 * A mustache template or a Node-RED environment variable: filled in at runtime,
 * so it names nothing in the editor. The same rule as the server's issue check
 * (`isDynamicValue` there).
 */
export function isDynamicValue(value: string): boolean {
    return /{{.+?}}/.test(value) || /^\$\{[a-zA-Z_]\w*\}$/.test(value);
}
