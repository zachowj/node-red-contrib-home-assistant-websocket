export interface SearchableItem {
    value: string;
    label: string;
    description?: string;
}

/** 3 = prefix, 2 = substring, 1 = the letters in order, 0 = no match. */
function score(text: string, word: string): number {
    if (text.startsWith(word)) return 3;
    if (text.includes(word)) return 2;
    let found = 0;
    for (let i = 0; i < text.length && found < word.length; i++) {
        if (text[i] === word[found]) found++;
    }
    return found === word.length ? 1 : 0;
}

/**
 * The items matching every word of `query` in their label, value or
 * description, best matches first. A blank query returns them all.
 */
export function filterItems<T extends SearchableItem>(
    items: T[],
    query: string,
): T[] {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return items;

    const matches: { item: T; total: number }[] = [];
    for (const item of items) {
        const fields = [item.label, item.value, item.description ?? ''].map(
            (field) => field.toLowerCase(),
        );
        const scores = words.map((word) =>
            Math.max(...fields.map((field) => score(field, word))),
        );
        if (scores.includes(0)) continue;
        matches.push({ item, total: scores.reduce((a, b) => a + b, 0) });
    }
    return matches.sort((a, b) => b.total - a.total).map((m) => m.item);
}
