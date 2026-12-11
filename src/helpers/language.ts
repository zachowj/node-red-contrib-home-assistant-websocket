const DEFAULT_LANGUAGE = 'en';

// Node-RED editor locales whose Home Assistant language code is not simply
// the locale without its region
const LANGUAGE_MAP: Record<string, string> = {
    'en-US': 'en',
    'es-ES': 'es',
    'zh-CN': 'zh-Hans',
    'zh-TW': 'zh-Hant',
    // Kept whole: Home Assistant has separate pt and pt-BR translations
    'pt-BR': 'pt-BR',
};

const LOCALE_PATTERN = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;

/**
 * Map a Node-RED editor locale to the language code Home Assistant uses for
 * its frontend translations.
 */
export function toHomeAssistantLanguage(locale?: string): string {
    if (!locale || !LOCALE_PATTERN.test(locale)) return DEFAULT_LANGUAGE;

    return LANGUAGE_MAP[locale] ?? locale.split('-')[0].toLowerCase();
}
