// Home Assistant descriptions carry `{placeholder}` tokens that its
// `description_placeholders` fill in. The result stays plain text: callers
// render it through Lit's escaping, never as HTML.

export type DescriptionPlaceholders = Record<string, unknown>;

/**
 * Replaces each `{name}` with its placeholder. An unknown name is dropped, so
 * a raw `{docs_url}` never shows. Braces that are not a name (JSON, `{}`) stay.
 */
export function fillPlaceholders(
    text: string,
    placeholders: DescriptionPlaceholders | undefined,
): string {
    return text.replace(/\{([A-Za-z_]\w*)\}/g, (_, name: string) => {
        const value = Object.prototype.hasOwnProperty.call(
            placeholders ?? {},
            name,
        )
            ? placeholders?.[name]
            : undefined;
        return value === undefined || value === null ? '' : String(value);
    });
}
