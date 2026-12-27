/**
 * Calls `handler` with the field each time it changes. Use it for every field
 * Node-RED fills: Node-RED announces its changes (each field's when the tray
 * opens, and its own widgets') only through jQuery, so `addEventListener`
 * misses them.
 *
 * `field` is an element or a selector; nothing happens when no element matches.
 * With `immediate`, `handler` is also called right away. Returns a function
 * that stops it.
 */
export function onFieldChange<T extends HTMLElement>(
    field: string | T,
    handler: (field: T) => void,
    { immediate = false }: { immediate?: boolean } = {},
): () => void {
    const element =
        typeof field === 'string' ? document.querySelector<T>(field) : field;
    if (!element) return () => {};

    const listener = () => handler(element);
    $(element).on('change', listener);
    if (immediate) listener();

    return () => {
        $(element).off('change', listener);
    };
}

/**
 * Shows the rows that match the selector `rows` while `test` passes for the
 * field's value, starting now. A checkbox's value is whether it is checked.
 * Works on Node-RED's rows and on lib rows.
 */
export function showRowsWhen(
    rows: string,
    field: string,
    test: (value: string | boolean) => boolean,
): void {
    onFieldChange(
        field,
        (element: HTMLInputElement) => {
            // The attribute, as a lib checkbox has it on its host element
            const isCheckbox = element.getAttribute('type') === 'checkbox';
            const value = isCheckbox ? element.checked : element.value;
            // Unlike `hidden`, this also wins from a row's own `display` rule
            $(rows).toggle(test(value));
        },
        { immediate: true },
    );
}
