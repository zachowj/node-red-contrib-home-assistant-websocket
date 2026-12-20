export interface SearchableItem {
    value: string;
    label: string;
    context?: string;
    description?: string;
}

const EXACT = 100;
const PLACE = 4;
const DOMAIN = 6;
const LOOSE = 1.5;
const IN_ID = 1.2;

/** Lower case, without accents. */
function fold(text: string): string {
    const lower = text.toLowerCase();
    // most ids and many names are ASCII, and normalizing is slow
    return /^[\0-\x7f]*$/.test(lower)
        ? lower
        : lower.normalize('NFD').replace(/\p{M}/gu, '');
}

/** The words of folded text, without punctuation. */
const wordsOf = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

interface QueryWord {
    text: string;
    /** Without punctuation. Empty if it has a dot, which is taken as it is. */
    joined: string;
}

interface Query {
    byId: boolean;
    /** Only items in one of these match, if there are any: `light.` */
    domains: string[];
    /** The query, if it is an id being typed. */
    typedId: string;
    words: QueryWord[];
    /** All the words without punctuation, if it isn't. */
    phrase: string;
}

/**
 * Whether the query's word starts one of `words`. It may run on into the next
 * ones, so that "livingroom" and "living-room" find "living room".
 */
function startsWord(words: string[], { joined }: QueryWord): boolean {
    if (!joined || !words.join('').includes(joined)) return false;
    return words.some((_, i) => words.slice(i).join('').startsWith(joined));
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
 * How well an id matches one being typed: 8 = all of it or of the part after the
 * dot, 7 = its start, 6 = the start of the part after the dot, 5 = elsewhere,
 * 0 = no match.
 */
function scoreId(id: string, typed: string): number {
    if (id === typed || id.endsWith(`.${typed}`)) return 8;
    if (id.startsWith(typed)) return 7;
    if (id.includes(`.${typed}`)) return 6;
    return id.includes(typed) ? 5 : 0;
}

/** How well an item matches the query's folded words; 0 = it doesn't. */
function scoreItem(item: SearchableItem, query: Query): number {
    const id = fold(item.value);
    const { domains } = query;
    if (domains.length > 0) {
        if (!domains.some((prefix) => id.startsWith(prefix))) return 0;
        if (query.words.length === 0) return DOMAIN;
    }
    const name = fold(item.label);
    const description = fold(item.description ?? '');
    if (query.typedId) {
        const inName = [name, description].some((text) =>
            text.includes(query.typedId),
        );
        return scoreId(id, query.typedId) || (inName ? 1 : 0);
    }

    // an id under the name isn't a name
    const names = description === id ? [name] : [name, description];
    const domain = query.byId && id.includes('.') ? id.split('.')[0] : '';
    const context = fold(item.context ?? '');
    const contextWords = wordsOf(context);

    let total = 0;
    // the least any word that matches the item itself gains as a place
    let targetGain = domains.length > 0 ? 0 : Infinity;
    let placeGain = 0;
    for (const word of query.words) {
        const own = Math.max(
            word.text === domain ? DOMAIN : 0,
            ...names.map((text) => score(text, word.text)),
        );
        const isPlace = startsWord(contextWords, word);
        let plain = own;
        if (own < 2) {
            if (
                isPlace ||
                context.includes(word.text) ||
                names.some((text) => startsWord(wordsOf(text), word))
            ) {
                plain = LOOSE;
            } else if (id.includes(word.text)) {
                plain = IN_ID;
            }
        }
        if (plain === 0) return 0;
        const gain = isPlace ? Math.max(0, PLACE - plain) : 0;
        total += plain;
        placeGain += gain;
        if (own >= 2) targetGain = Math.min(targetGain, gain);
    }
    // one word has to say what to look for: the others can name its place
    if (targetGain !== Infinity) total += placeGain - targetGain;
    return query.phrase && wordsOf(name).join(' ') === query.phrase
        ? total + EXACT
        : total;
}

/**
 * The items matching every word of `query` in their label, value, context or
 * description, best matches first. A blank query returns them all.
 *
 * A single word with a dot or an underscore is an id being typed, and only finds
 * what has that text in its id or name. Any other query is about names. An item's exact name
 * comes first. Its domain counts most of the words, then those that name its
 * place ("living room" in "living room light"), in any order. Words found only
 * in its id count little.
 *
 * A word that is a domain and its dot (`light.`) leaves only items in it.
 *
 * Turn `byId` off when the values aren't ids like `light.desk_lamp`.
 */
export function filterItems<T extends SearchableItem>(
    items: T[],
    query: string,
    { byId = true }: { byId?: boolean } = {},
): T[] {
    const text = fold(query).trim();
    if (!text) return items;
    const isDomain = (word: string) =>
        byId &&
        /^[a-z0-9_]+\.$/.test(word) &&
        items.some((item) => fold(item.value).startsWith(word));
    const all = text.split(/\s+/);
    const domains = all.filter(isDomain);
    const rest = all.filter((word) => !domains.includes(word));
    const typedId =
        byId && rest.length === 1 && /[._]/.test(rest[0]) ? rest[0] : '';
    const parsed: Query = {
        byId,
        domains,
        typedId,
        words: rest.map((word) => ({
            text: word,
            joined: word.includes('.') ? '' : wordsOf(word).join(''),
        })),
        phrase: typedId ? '' : wordsOf(rest.join(' ')).join(' '),
    };

    return items
        .map((item) => ({ item, total: scoreItem(item, parsed) }))
        .filter(({ total }) => total > 0)
        .sort((a, b) => b.total - a.total)
        .map(({ item }) => item);
}
