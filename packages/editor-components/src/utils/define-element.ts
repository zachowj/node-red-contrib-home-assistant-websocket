/**
 * Defines a custom element once. Node-RED re-injects node HTML on palette
 * upgrades and dev reloads, and `customElements.define` throws on a repeated
 * tag, so an already defined tag is skipped (with a warning in dev).
 *
 * Deliberately has no imports, so the editor can load it without pulling in
 * any component.
 */
export function defineElement(
    tag: string,
    ctor: CustomElementConstructor,
): void {
    if (customElements.get(tag)) {
        if (
            typeof process === 'undefined' ||
            process.env.NODE_ENV !== 'production'
        ) {
            console.warn(`[ha-ws] <${tag}> is already defined, skipping`);
        }
        return;
    }
    customElements.define(tag, ctor);
}
