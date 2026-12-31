const PROJECT =
    'https://hosted.weblate.org/projects/node-red-contrib-home-assistant-websocket/';

/** The languages in `locales/`, each with its Weblate code. */
const SHIPPED = new Map([
    ['de', 'de'],
    ['es', 'es'],
    ['fr', 'fr'],
    ['ja', 'ja'],
    ['ko', 'ko'],
    ['pt-BR', 'pt_BR'],
    ['ru', 'ru'],
    ['sk', 'sk'],
    ['zh-CN', 'zh_Hans'],
    ['zh-TW', 'zh_Hant'],
]);

/**
 * The shipped languages that a person has proofread, by their folder in
 * `locales/`. They ask for no help.
 */
const PROOFREAD: readonly string[] = [];

/**
 * The language Node-RED loads our strings in. Not `RED.i18n.lang()`, which
 * answers `en-US` for a language that Node-RED itself doesn't have, such as
 * Slovak.
 */
const editorLanguage = () =>
    localStorage.getItem('editor-language') || navigator.language;

export interface TranslationLink {
    href: string;
    /** The name, in English, of a language that doesn't ship yet. */
    unshippedName?: string;
}

/** Where to help translate the editor's language, if it could use help. */
export function translationLink(
    proofread = PROOFREAD,
): TranslationLink | undefined {
    const language = editorLanguage();
    const [base] = language.split('-');
    if (base === 'en') return undefined;

    // Node-RED gives `de-AT` the strings of `de`
    const shipped = [language, base].find((tag) => SHIPPED.has(tag));
    if (!shipped) {
        const names = new Intl.DisplayNames(['en'], { type: 'language' });
        // The region matters only beside another of the language's: "Italian",
        // not "Italian (Italy)", but "European Portuguese"
        const regional = [...SHIPPED.keys()].some((tag) =>
            tag.startsWith(`${base}-`),
        );
        return {
            href: PROJECT,
            unshippedName: names.of(regional ? language : base),
        };
    }
    if (proofread.includes(shipped)) return undefined;
    return { href: `${PROJECT}editor/${SHIPPED.get(shipped)}/` };
}
